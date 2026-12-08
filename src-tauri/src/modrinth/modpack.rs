use crate::error::{LaikaError, LaikaResult};
use crate::mojang::downloader::{download_batch, DownloadTask, ProgressEmitter};
use crate::state::{AppState, InstalledMod, InstanceConfig, LoaderType};
use serde::Deserialize;
use std::collections::HashMap;
use std::io::{Cursor, Read};
use std::path::{Component, Path, PathBuf};
use uuid::Uuid;
use zip::ZipArchive;

#[derive(Debug, Deserialize)]
struct MrpackIndex {
    name: String,
    #[serde(default)]
    files: Vec<MrpackFile>,
    #[serde(default)]
    dependencies: HashMap<String, String>,
}

#[derive(Debug, Deserialize)]
struct MrpackFile {
    path: String,
    #[serde(default)]
    hashes: HashMap<String, String>,
    #[serde(default)]
    downloads: Vec<String>,
    env: Option<MrpackEnv>,
}

#[derive(Debug, Deserialize)]
struct MrpackEnv {
    client: Option<String>,
}

pub async fn install_mrpack_bytes(
    state: &AppState,
    bytes: &[u8],
    custom_name: Option<&str>,
    emitter: Option<&ProgressEmitter>,
) -> LaikaResult<InstanceConfig> {
    let index = parse_mrpack_index(bytes)?;

    let mc_version = index
        .dependencies
        .get("minecraft")
        .cloned()
        .ok_or_else(|| LaikaError::Validation("Modpack is missing Minecraft version".to_string()))?;

    let (loader_type, loader_version) = if let Some(v) = index.dependencies.get("fabric-loader") {
        (LoaderType::Fabric, Some(v.clone()))
    } else if let Some(v) = index.dependencies.get("neoforge") {
        (LoaderType::NeoForge, Some(v.clone()))
    } else if let Some(v) = index.dependencies.get("forge") {
        (LoaderType::Forge, Some(v.clone()))
    } else {
        (LoaderType::Vanilla, None)
    };

    let raw_name = custom_name
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .unwrap_or(index.name.trim());
    let mut final_name = if raw_name.is_empty() {
        format!("Modpack {mc_version}")
    } else {
        raw_name.to_string()
    };
    if final_name.len() > 64 {
        final_name.truncate(64);
    }

    let settings = state.settings.read().await.clone();
    let id = format!("inst-{}", &Uuid::new_v4().simple().to_string()[..10]);
    let mut instance = InstanceConfig {
        id: id.clone(),
        name: final_name,
        mc_version,
        loader_type,
        loader_version,
        min_ram_mb: settings.default_min_ram_mb,
        max_ram_mb: settings.default_max_ram_mb,
        java_path: None,
        installed_mods: Vec::new(),
        override_ram: false,
        jvm_args: None,
        window_width: None,
        window_height: None,
        fullscreen: false,
    };

    let instance_dir = state.instance_dir(&id)?;
    state.save_instance(&instance).await?;

    let mut tasks = Vec::new();
    let mut tracked_mods = Vec::new();

    for file in &index.files {
        if file
            .env
            .as_ref()
            .and_then(|e| e.client.as_deref())
            .map(|c| c == "unsupported")
            .unwrap_or(false)
        {
            continue;
        }
        let Some(url) = file.downloads.first() else {
            continue;
        };
        let rel = sanitize_relative_path(&file.path)?;
        let dest = instance_dir.join(&rel);
        let file_name = rel
            .file_name()
            .and_then(|n| n.to_str())
            .unwrap_or("file")
            .to_string();

        tasks.push(DownloadTask {
            url: url.clone(),
            dest,
            sha1: file.hashes.get("sha1").cloned(),
            sha512: file.hashes.get("sha512").cloned(),
            label: file_name.clone(),
        });

        if let Some(proj_type) = project_type_for_path(&rel) {
            let title = Path::new(&file_name)
                .file_stem()
                .and_then(|s| s.to_str())
                .unwrap_or(&file_name)
                .to_string();
            tracked_mods.push(InstalledMod {
                project_id: format!("pack-{}", &Uuid::new_v4().simple().to_string()[..12]),
                version_id: "modpack".to_string(),
                title,
                file_name,
                project_type: proj_type.to_string(),
                enabled: true,
                is_local: true,
            });
        }
    }

    if !tasks.is_empty() {
        download_batch(&state.http, tasks, "Modpack", emitter).await?;
    }

    if let Some(em) = emitter {
        em.emit("Modpack", "Extracting overrides...", 0, 1);
    }

    let bytes_owned = bytes.to_vec();
    let dir_clone = instance_dir.clone();
    tokio::task::spawn_blocking(move || extract_overrides(&bytes_owned, &dir_clone))
        .await
        .map_err(|e| LaikaError::Other(e.to_string()))??;

    instance.installed_mods = tracked_mods;
    state.save_instance(&instance).await?;

    if let Some(em) = emitter {
        em.emit("Modpack", "Modpack ready", 1, 1);
    }
    Ok(instance)
}

fn parse_mrpack_index(bytes: &[u8]) -> LaikaResult<MrpackIndex> {
    let mut archive = ZipArchive::new(Cursor::new(bytes))
        .map_err(|e| LaikaError::Validation(format!("Invalid .mrpack archive: {e}")))?;
    let mut index_file = archive
        .by_name("modrinth.index.json")
        .map_err(|_| LaikaError::Validation("Archive is missing modrinth.index.json".to_string()))?;
    let mut raw = String::new();
    index_file.read_to_string(&mut raw)?;
    Ok(serde_json::from_str(&raw)?)
}

fn extract_overrides(bytes: &[u8], instance_dir: &Path) -> LaikaResult<()> {
    let mut archive = ZipArchive::new(Cursor::new(bytes))
        .map_err(|e| LaikaError::Other(format!("ZIP read error: {e}")))?;

    for idx in 0..archive.len() {
        let mut entry = archive
            .by_index(idx)
            .map_err(|e| LaikaError::Other(format!("ZIP entry error: {e}")))?;
        if entry.is_dir() {
            continue;
        }
        let name = entry.name().replace('\\', "/");
        let sub = if let Some(rest) = name.strip_prefix("overrides/") {
            rest
        } else if let Some(rest) = name.strip_prefix("client-overrides/") {
            rest
        } else {
            continue;
        };
        let Ok(rel) = sanitize_relative_path(sub) else {
            continue;
        };
        let dest = instance_dir.join(rel);
        if let Some(parent) = dest.parent() {
            std::fs::create_dir_all(parent)?;
        }
        let mut buf = Vec::new();
        entry.read_to_end(&mut buf)?;
        std::fs::write(&dest, &buf)?;
    }
    Ok(())
}

fn sanitize_relative_path(raw: &str) -> LaikaResult<PathBuf> {
    let clean = raw.replace('\\', "/");
    let mut out = PathBuf::new();
    for comp in Path::new(&clean).components() {
        match comp {
            Component::Normal(part) => out.push(part),
            Component::CurDir => {}
            _ => {
                return Err(LaikaError::Validation(format!(
                    "Unsafe path inside modpack: {raw}"
                )));
            }
        }
    }
    if out.as_os_str().is_empty() {
        return Err(LaikaError::Validation("Empty path in modpack".to_string()));
    }
    Ok(out)
}

fn project_type_for_path(rel: &Path) -> Option<&'static str> {
    let first = rel.components().next()?.as_os_str().to_str()?;
    match first {
        "mods" => Some("mod"),
        "plugins" => Some("plugin"),
        "shaderpacks" => Some("shader"),
        "resourcepacks" => Some("resourcepack"),
        "datapacks" => Some("datapack"),
        _ => None,
    }
}
