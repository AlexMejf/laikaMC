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

const NEOFORGE_VERSIONS_URL: &str =
    "https://maven.neoforged.net/api/maven/versions/releases/net/neoforged/neoforge";
const NEOFORGE_MAVEN_BASE: &str = "https://maven.neoforged.net/releases/net/neoforged/neoforge";

#[derive(Debug, Deserialize)]
struct MavenVersionsResponse {
    versions: Vec<String>,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct NeoForgeProfileJson {
    main_class: String,
    libraries: Vec<Library>,
    arguments: Option<VersionArguments>,
}

pub async fn fetch_neoforge_versions(
    state: &AppState,
    mc_version: &str,
) -> LaikaResult<Vec<String>> {
    let prefix = mc_to_neoforge_prefix(mc_version);
    let resp: MavenVersionsResponse = state
        .http
        .get(NEOFORGE_VERSIONS_URL)
        .send()
        .await?
        .error_for_status()?
        .json()
        .await?;

    let mut matched: Vec<String> = resp
        .versions
        .into_iter()
        .filter(|v| prefix.as_deref().map(|p| v.starts_with(p)).unwrap_or(true))
        .collect();
    matched.reverse();
    Ok(matched)
}

fn mc_to_neoforge_prefix(mc_version: &str) -> Option<String> {
    let stripped = mc_version.strip_prefix("1.")?;
    let mut parts = stripped.split('.');
    let minor = parts.next()?;
    let patch = parts.next().unwrap_or("0");
    Some(format!("{minor}.{patch}."))
}

pub async fn resolve_neoforge_loader(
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
            let list = fetch_neoforge_versions(state, mc_version).await?;
            list.into_iter().next().ok_or_else(|| {
                LaikaError::VersionNotFound(format!(
                    "No hay versiones de NeoForge para Minecraft {mc_version}"
                ))
            })?
        }
    };

    let profile_id = format!("neoforge-{version}");
    let version_dir = state.versions_dir().join(&profile_id);
    let profile_json_path = version_dir.join(format!("{profile_id}.json"));

    if !profile_json_path.is_file() {
        run_neoforge_installer(state, &version, java_bin, emitter).await?;
    }

    if !profile_json_path.is_file() {
        return Err(LaikaError::Launch(format!(
            "El instalador de NeoForge no generó el perfil esperado: {}",
            profile_json_path.display()
        )));
    }

    let raw = tokio::fs::read_to_string(&profile_json_path).await?;
    let profile: NeoForgeProfileJson = serde_json::from_str(&raw)?;

    let downloaded =
        resolve_and_download_libraries(state, &profile.libraries, natives_dir, emitter).await?;

    let extra_jvm_args = profile
        .arguments
        .as_ref()
        .and_then(|a| a.jvm.as_deref())
        .map(flatten_arg_values)
        .unwrap_or_default();

    let extra_game_args = profile
        .arguments
        .as_ref()
        .and_then(|a| a.game.as_deref())
        .map(flatten_arg_values)
        .unwrap_or_default();

    Ok(ResolvedLoader {
        main_class: profile.main_class,
        libraries: downloaded,
        extra_jvm_args,
        extra_game_args,
    })
}

async fn run_neoforge_installer(
    state: &AppState,
    version: &str,
    java_bin: &Path,
    emitter: Option<&ProgressEmitter>,
) -> LaikaResult<()> {
    let installer_name = format!("neoforge-{version}-installer.jar");
    let installer_url = format!("{NEOFORGE_MAVEN_BASE}/{version}/{installer_name}");
    let installer_path = state
        .versions_dir()
        .join(format!("neoforge-{version}"))
        .join(&installer_name);

    if let Some(em) = emitter {
        em.emit("NeoForge", &format!("Descargando {installer_name}"), 0, 2);
    }

    let task = DownloadTask {
        url: installer_url,
        dest: installer_path.clone(),
        sha1: None,
        sha512: None,
        label: installer_name.clone(),
    };
    download_single(&state.http, &task).await?;

    let profiles_json = state.base_dir.join("launcher_profiles.json");
    if !profiles_json.is_file() {
        tokio::fs::write(&profiles_json, r#"{"profiles":{}}"#).await?;
    }

    if let Some(em) = emitter {
        em.emit(
            "NeoForge",
            &format!("Instalando parches de NeoForge {version} (puede tardar 1-2 min)..."),
            1,
            2,
        );
    }

    let mut cmd = Command::new(java_bin);
    cmd.arg("-jar")
        .arg(&installer_path)
        .arg("--installClient")
        .arg(&state.base_dir);

    #[cfg(target_os = "windows")]
    {
        cmd.creation_flags(0x08000000);
    }

    let output = cmd.output().await.map_err(|e| {
        LaikaError::Launch(format!("No se pudo ejecutar el instalador de NeoForge: {e}"))
    })?;

    if !output.status.success() {
        let stderr = String::from_utf8_lossy(&output.stderr);
        let stdout = String::from_utf8_lossy(&output.stdout);
        let detail = if stderr.trim().is_empty() {
            stdout.lines().rev().take(6).collect::<Vec<_>>().join(" | ")
        } else {
            stderr.lines().rev().take(6).collect::<Vec<_>>().join(" | ")
        };
        return Err(LaikaError::Launch(format!(
            "El instalador de NeoForge falló: {detail}"
        )));
    }

    if let Some(em) = emitter {
        em.emit("NeoForge", &format!("NeoForge {version} listo"), 2, 2);
    }

    Ok(())
}

fn flatten_arg_values(items: &[Value]) -> Vec<String> {
    let mut out = Vec::new();
    for item in items {
        match item {
            Value::String(s) => out.push(s.clone()),
            Value::Object(map) => {
                let allowed = match map.get("rules") {
                    Some(rv) => serde_json::from_value::<Vec<Rule>>(rv.clone())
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
                            for v in arr {
                                if let Some(s) = v.as_str() {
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
    out
}
