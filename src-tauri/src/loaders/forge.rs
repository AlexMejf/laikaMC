use crate::error::{LaikaError, LaikaResult};
use crate::loaders::ResolvedLoader;
use crate::mojang::downloader::{download_single, DownloadTask, ProgressEmitter};
use crate::mojang::libraries::{resolve_and_download_libraries, rules_allow};
use crate::mojang::manifest::{Library, Rule, VersionArguments};
use crate::state::AppState;
use serde::Deserialize;
use serde_json::Value;
use std::path::Path;
use tokio::process::Command;

const FORGE_METADATA_URL: &str =
    "https://maven.minecraftforge.net/net/minecraftforge/forge/maven-metadata.xml";
const FORGE_MAVEN_BASE: &str = "https://maven.minecraftforge.net/net/minecraftforge/forge";

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct ForgeProfileJson {
    main_class: String,
    libraries: Vec<Library>,
    arguments: Option<VersionArguments>,
    minecraft_arguments: Option<String>,
}

pub async fn fetch_forge_versions(
    state: &AppState,
    mc_version: &str,
) -> LaikaResult<Vec<String>> {
    let xml = state
        .http
        .get(FORGE_METADATA_URL)
        .send()
        .await?
        .error_for_status()?
        .text()
        .await?;

    let prefix = format!("{mc_version}-");
    let mut matched = Vec::new();

    for chunk in xml.split("<version>").skip(1) {
        if let Some(raw) = chunk.split("</version>").next() {
            let trimmed = raw.trim();
            if let Some(rest) = trimmed.strip_prefix(&prefix) {
                let clean = rest
                    .strip_suffix(&format!("-{mc_version}"))
                    .unwrap_or(rest);
                if !clean.is_empty() && !matched.iter().any(|v| v == clean) {
                    matched.push(clean.to_string());
                }
            }
        }
    }

    Ok(matched)
}

pub async fn resolve_forge_loader(
    state: &AppState,
    mc_version: &str,
    loader_version: Option<&str>,
    java_bin: &Path,
    natives_dir: &Path,
    emitter: Option<&ProgressEmitter>,
) -> LaikaResult<ResolvedLoader> {
    let version = match loader_version.filter(|v| !v.trim().is_empty()) {
        Some(v) => v.to_string(),
        None => {
            let list = fetch_forge_versions(state, mc_version).await?;
            list.into_iter().next().ok_or_else(|| {
                LaikaError::VersionNotFound(format!(
                    "No Forge versions found for Minecraft {mc_version}"
                ))
            })?
        }
    };

    let full_id = format!("{mc_version}-{version}");
    let profile_id = format!("{mc_version}-forge-{version}");
    let version_dir = state.versions_dir().join(&profile_id);
    let profile_json_path = version_dir.join(format!("{profile_id}.json"));

    if !profile_json_path.is_file() {
        run_forge_installer(state, &full_id, java_bin, emitter).await?;
    }

    if !profile_json_path.is_file() {
        return Err(LaikaError::Launch(format!(
            "Forge installer did not generate expected profile: {}",
            profile_json_path.display()
        )));
    }

    let raw = tokio::fs::read_to_string(&profile_json_path).await?;
    let profile: ForgeProfileJson = serde_json::from_str(&raw)?;
    let libraries =
        resolve_and_download_libraries(state, &profile.libraries, natives_dir, emitter).await?;

    let mut extra_jvm_args = Vec::new();
    let mut extra_game_args = Vec::new();

    if let Some(args) = &profile.arguments {
        if let Some(jvm) = &args.jvm {
            collect_profile_args(jvm, &mut extra_jvm_args);
        }
        if let Some(game) = &args.game {
            collect_profile_args(game, &mut extra_game_args);
        }
    } else if let Some(legacy) = &profile.minecraft_arguments {
        let mut iter = legacy.split_whitespace();
        while let Some(tok) = iter.next() {
            if tok == "--tweakClass" {
                if let Some(cls) = iter.next() {
                    extra_game_args.push("--tweakClass".to_string());
                    extra_game_args.push(cls.to_string());
                }
            }
        }
    }

    Ok(ResolvedLoader {
        main_class: profile.main_class,
        libraries,
        extra_jvm_args,
        extra_game_args,
    })
}

async fn run_forge_installer(
    state: &AppState,
    full_id: &str,
    java_bin: &Path,
    emitter: Option<&ProgressEmitter>,
) -> LaikaResult<()> {
    let installer_name = format!("forge-{full_id}-installer.jar");
    let installer_url = format!("{FORGE_MAVEN_BASE}/{full_id}/{installer_name}");
    let installer_path = state
        .versions_dir()
        .join("installers")
        .join(&installer_name);

    if let Some(em) = emitter {
        em.emit("Forge", &format!("Downloading {installer_name}"), 0, 2);
    }

    let task = DownloadTask {
        url: installer_url,
        dest: installer_path.clone(),
        sha1: None,
        sha512: None,
        label: installer_name,
    };
    download_single(&state.http, &task).await?;

    let data_dir = state.data_dir();
    let profiles_json = data_dir.join("launcher_profiles.json");
    if !profiles_json.is_file() {
        tokio::fs::write(&profiles_json, r#"{"profiles":{}}"#).await?;
    }

    if let Some(em) = emitter {
        em.emit(
            "Forge",
            &format!("Installing Forge {full_id} (may take 1-2 min)..."),
            1,
            2,
        );
    }

    let mut cmd = Command::new(java_bin);
    cmd.arg("-jar")
        .arg(&installer_path)
        .arg("--installClient")
        .arg(&data_dir);

    #[cfg(target_os = "windows")]
    {
        cmd.creation_flags(0x08000000);
    }

    let output = cmd
        .output()
        .await
        .map_err(|e| LaikaError::Launch(format!("Could not run Forge installer: {e}")))?;

    if !output.status.success() {
        let stderr = String::from_utf8_lossy(&output.stderr);
        let stdout = String::from_utf8_lossy(&output.stdout);
        return Err(LaikaError::Launch(format!(
            "Forge installer failed ({}): {} {}",
            output.status,
            stderr.trim(),
            stdout.trim()
        )));
    }

    if let Some(em) = emitter {
        em.emit("Forge", "Forge installed", 2, 2);
    }
    Ok(())
}

fn collect_profile_args(items: &[Value], out: &mut Vec<String>) {
    for item in items {
        match item {
            Value::String(s) => out.push(s.clone()),
            Value::Object(map) => {
                let allowed = match map.get("rules") {
                    Some(rules_val) => serde_json::from_value::<Vec<Rule>>(rules_val.clone())
                        .map(|r| rules_allow(&Some(r)))
                        .unwrap_or(false),
                    None => true,
                };
                if !allowed {
                    continue;
                }
                if let Some(val) = map.get("value") {
                    match val {
                        Value::String(s) => out.push(s.clone()),
                        Value::Array(arr) => {
                            for entry in arr {
                                if let Some(s) = entry.as_str() {
                                    out.push(s.to_string());
                                }
                            }
                        }
                        _ => {}
                    }
                }
            }
            _ => {}
        }
    }
}
