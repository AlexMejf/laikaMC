use crate::error::{LaikaError, LaikaResult};
use crate::state::{AppState, InstanceConfig};
use serde::Serialize;
use std::io::Write;
use std::path::{Path, PathBuf};
use std::time::{SystemTime, UNIX_EPOCH};
use tauri::State;
use uuid::Uuid;
use zip::write::SimpleFileOptions;
use zip::ZipWriter;

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct WorldEntry {
    pub name: String,
    pub size_bytes: u64,
    pub modified_epoch: u64,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ScreenshotEntry {
    pub name: String,
    pub path: String,
    pub size_bytes: u64,
    pub modified_epoch: u64,
}

#[tauri::command]
pub async fn open_instance_folder(
    state: State<'_, AppState>,
    instance_id: String,
    subfolder: Option<String>,
) -> LaikaResult<()> {
    let base = state.instance_dir(&instance_id)?;
    let target = match subfolder.as_deref().map(str::trim).filter(|s| !s.is_empty()) {
        Some(sub)
            if matches!(
                sub,
                "saves" | "screenshots" | "mods" | "plugins" | "shaderpacks" | "resourcepacks" | "backups"
            ) =>
        {
            let p = base.join(sub);
            tokio::fs::create_dir_all(&p).await?;
            p
        }
        _ => {
            tokio::fs::create_dir_all(&base).await?;
            base
        }
    };
    open_in_file_manager(&target)
}

#[tauri::command]
pub async fn open_instance_file(
    state: State<'_, AppState>,
    instance_id: String,
    subfolder: String,
    file_name: String,
) -> LaikaResult<()> {
    if !matches!(subfolder.as_str(), "screenshots" | "backups") {
        return Err(LaikaError::Validation("Subfolder not allowed".to_string()));
    }
    let clean = Path::new(&file_name)
        .file_name()
        .and_then(|n| n.to_str())
        .filter(|n| !n.is_empty() && !n.contains(".."))
        .ok_or_else(|| LaikaError::Validation("Invalid file name".to_string()))?;
    let target = state.instance_dir(&instance_id)?.join(&subfolder).join(clean);
    if !target.is_file() {
        return Err(LaikaError::Other("File not found".to_string()));
    }
    open_in_file_manager(&target)
}

#[allow(clippy::too_many_arguments)]
#[tauri::command]
pub async fn update_instance(
    state: State<'_, AppState>,
    instance_id: String,
    name: String,
    min_ram_mb: u32,
    max_ram_mb: u32,
    override_ram: bool,
    jvm_args: Option<String>,
    window_width: Option<u32>,
    window_height: Option<u32>,
    fullscreen: bool,
) -> LaikaResult<InstanceConfig> {
    let clean_name = name.trim();
    if clean_name.is_empty() || clean_name.len() > 64 {
        return Err(LaikaError::Validation(
            "Name must be between 1 and 64 characters".to_string(),
        ));
    }
    if min_ram_mb < 512 || max_ram_mb > 65536 || min_ram_mb > max_ram_mb {
        return Err(LaikaError::Validation(
            "Invalid RAM range (512MB - 65536MB)".to_string(),
        ));
    }

    let mut cfg = state.load_instance(&instance_id).await?;
    cfg.name = clean_name.to_string();
    cfg.min_ram_mb = min_ram_mb;
    cfg.max_ram_mb = max_ram_mb;
    cfg.override_ram = override_ram;
    cfg.jvm_args = jvm_args
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty());
    cfg.window_width = window_width.filter(|&w| w >= 320);
    cfg.window_height = window_height.filter(|&h| h >= 240);
    cfg.fullscreen = fullscreen;

    state.save_instance(&cfg).await?;
    Ok(cfg)
}

#[tauri::command]
pub async fn duplicate_instance(
    state: State<'_, AppState>,
    instance_id: String,
) -> LaikaResult<InstanceConfig> {
    let src_cfg = state.load_instance(&instance_id).await?;
    let src_dir = state.instance_dir(&instance_id)?;

    let new_id = format!("inst-{}", &Uuid::new_v4().simple().to_string()[..10]);
    let mut new_name = format!("{} (Copy)", src_cfg.name);
    if new_name.len() > 64 {
        new_name.truncate(64);
    }

    let mut new_cfg = src_cfg.clone();
    new_cfg.id = new_id.clone();
    new_cfg.name = new_name;

    let dst_dir = state.instance_dir(&new_id)?;
    state.save_instance(&new_cfg).await?;

    let src_clone = src_dir.clone();
    let dst_clone = dst_dir.clone();
    tokio::task::spawn_blocking(move || copy_instance_contents(&src_clone, &dst_clone))
        .await
        .map_err(|e| LaikaError::Other(e.to_string()))??;

    Ok(new_cfg)
}

#[tauri::command]
pub async fn list_instance_worlds(
    state: State<'_, AppState>,
    instance_id: String,
) -> LaikaResult<Vec<WorldEntry>> {
    let saves_dir = state.instance_dir(&instance_id)?.join("saves");
    tokio::task::spawn_blocking(move || scan_worlds(&saves_dir))
        .await
        .map_err(|e| LaikaError::Other(e.to_string()))?
}

#[tauri::command]
pub async fn backup_instance_world(
    state: State<'_, AppState>,
    instance_id: String,
    world_name: String,
) -> LaikaResult<String> {
    let clean_world = Path::new(&world_name)
        .file_name()
        .and_then(|n| n.to_str())
        .filter(|n| !n.is_empty() && !n.contains(".."))
        .ok_or_else(|| LaikaError::Validation("Invalid world name".to_string()))?
        .to_string();

    let inst_dir = state.instance_dir(&instance_id)?;
    let world_dir = inst_dir.join("saves").join(&clean_world);
    if !world_dir.is_dir() {
        return Err(LaikaError::Other("World folder not found".to_string()));
    }

    let backups_dir = inst_dir.join("backups");
    tokio::fs::create_dir_all(&backups_dir).await?;
    let ts = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_secs())
        .unwrap_or(0);
    let zip_name = format!("{clean_world}-{ts}.zip");
    let zip_path = backups_dir.join(&zip_name);

    let zip_path_clone = zip_path.clone();
    tokio::task::spawn_blocking(move || zip_directory(&world_dir, &zip_path_clone))
        .await
        .map_err(|e| LaikaError::Other(e.to_string()))??;

    Ok(zip_name)
}

#[tauri::command]
pub async fn list_instance_screenshots(
    state: State<'_, AppState>,
    instance_id: String,
) -> LaikaResult<Vec<ScreenshotEntry>> {
    let dir = state.instance_dir(&instance_id)?.join("screenshots");
    tokio::task::spawn_blocking(move || scan_screenshots(&dir))
        .await
        .map_err(|e| LaikaError::Other(e.to_string()))?
}

fn scan_worlds(saves_dir: &Path) -> LaikaResult<Vec<WorldEntry>> {
    if !saves_dir.is_dir() {
        return Ok(Vec::new());
    }
    let mut out = Vec::new();
    for entry in std::fs::read_dir(saves_dir)?.flatten() {
        let path = entry.path();
        if path.is_dir() {
            let name = entry.file_name().to_string_lossy().to_string();
            let size_bytes = dir_size(&path);
            let modified_epoch = entry
                .metadata()
                .ok()
                .and_then(|m| m.modified().ok())
                .and_then(|t| t.duration_since(UNIX_EPOCH).ok())
                .map(|d| d.as_secs())
                .unwrap_or(0);
            out.push(WorldEntry {
                name,
                size_bytes,
                modified_epoch,
            });
        }
    }
    out.sort_by(|a, b| b.modified_epoch.cmp(&a.modified_epoch));
    Ok(out)
}

fn scan_screenshots(dir: &Path) -> LaikaResult<Vec<ScreenshotEntry>> {
    if !dir.is_dir() {
        return Ok(Vec::new());
    }
    let mut out = Vec::new();
    for entry in std::fs::read_dir(dir)?.flatten() {
        let path = entry.path();
        let is_img = path
            .extension()
            .and_then(|e| e.to_str())
            .map(|e| matches!(e.to_ascii_lowercase().as_str(), "png" | "jpg" | "jpeg"))
            .unwrap_or(false);
        if path.is_file() && is_img {
            let meta = entry.metadata().ok();
            let size_bytes = meta.as_ref().map(|m| m.len()).unwrap_or(0);
            let modified_epoch = meta
                .and_then(|m| m.modified().ok())
                .and_then(|t| t.duration_since(UNIX_EPOCH).ok())
                .map(|d| d.as_secs())
                .unwrap_or(0);
            out.push(ScreenshotEntry {
                name: entry.file_name().to_string_lossy().to_string(),
                path: path.to_string_lossy().to_string(),
                size_bytes,
                modified_epoch,
            });
        }
    }
    out.sort_by(|a, b| b.modified_epoch.cmp(&a.modified_epoch));
    Ok(out)
}

fn dir_size(dir: &Path) -> u64 {
    let mut total = 0u64;
    if let Ok(entries) = std::fs::read_dir(dir) {
        for entry in entries.flatten() {
            let p = entry.path();
            if p.is_dir() {
                total = total.saturating_add(dir_size(&p));
            } else if let Ok(m) = entry.metadata() {
                total = total.saturating_add(m.len());
            }
        }
    }
    total
}

fn copy_instance_contents(src: &Path, dst: &Path) -> LaikaResult<()> {
    for sub in [
        "mods",
        "plugins",
        "shaderpacks",
        "resourcepacks",
        "datapacks",
        "config",
    ] {
        let s = src.join(sub);
        if s.is_dir() {
            copy_dir_recursive(&s, &dst.join(sub))?;
        }
    }
    let opts = src.join("options.txt");
    if opts.is_file() {
        let _ = std::fs::copy(&opts, dst.join("options.txt"));
    }
    Ok(())
}

fn copy_dir_recursive(src: &Path, dst: &Path) -> LaikaResult<()> {
    std::fs::create_dir_all(dst)?;
    for entry in std::fs::read_dir(src)?.flatten() {
        let from = entry.path();
        let to = dst.join(entry.file_name());
        if from.is_dir() {
            copy_dir_recursive(&from, &to)?;
        } else {
            std::fs::copy(&from, &to)?;
        }
    }
    Ok(())
}

fn zip_directory(src_dir: &Path, zip_path: &Path) -> LaikaResult<()> {
    let file = std::fs::File::create(zip_path)?;
    let mut zip = ZipWriter::new(file);
    let opts = SimpleFileOptions::default();
    let mut stack: Vec<(PathBuf, String)> = vec![(src_dir.to_path_buf(), String::new())];

    while let Some((cur_dir, prefix)) = stack.pop() {
        for entry in std::fs::read_dir(&cur_dir)?.flatten() {
            let p = entry.path();
            let name = entry.file_name().to_string_lossy().to_string();
            let rel = if prefix.is_empty() {
                name
            } else {
                format!("{prefix}/{name}")
            };
            if p.is_dir() {
                stack.push((p, rel));
            } else if p.is_file() {
                let bytes = std::fs::read(&p)?;
                zip.start_file(&rel, opts)
                    .map_err(|e| LaikaError::Other(format!("ZIP error: {e}")))?;
                zip.write_all(&bytes)?;
            }
        }
    }
    zip.finish()
        .map_err(|e| LaikaError::Other(format!("ZIP finish error: {e}")))?;
    Ok(())
}

fn open_in_file_manager(path: &Path) -> LaikaResult<()> {
    #[cfg(target_os = "windows")]
    {
        std::process::Command::new("explorer")
            .arg(path)
            .spawn()
            .map_err(|e| LaikaError::Other(format!("Could not open Explorer: {e}")))?;
        Ok(())
    }
    #[cfg(not(target_os = "windows"))]
    {
        let _ = path;
        Ok(())
    }
}
