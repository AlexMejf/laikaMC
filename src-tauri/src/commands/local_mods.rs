use crate::error::{LaikaError, LaikaResult};
use crate::modrinth::installer::target_folder_for_type;
use crate::state::{AppState, InstalledMod, InstanceConfig};
use base64::engine::general_purpose::STANDARD as BASE64_STANDARD;
use base64::Engine;
use std::io::Cursor;
use std::path::Path;
use tauri::State;
use uuid::Uuid;
use zip::ZipArchive;

const MAX_LOCAL_MOD_BYTES: usize = 256 * 1024 * 1024;

#[tauri::command]
pub async fn import_local_mod(
    state: State<'_, AppState>,
    instance_id: String,
    file_name: String,
    project_type: String,
    data_base64: String,
) -> LaikaResult<InstanceConfig> {
    let clean_name = Path::new(&file_name)
        .file_name()
        .and_then(|n| n.to_str())
        .map(str::trim)
        .filter(|n| !n.is_empty() && !n.contains("..") && !n.contains('/') && !n.contains('\\'))
        .ok_or_else(|| LaikaError::Validation("Invalid mod file name".to_string()))?
        .to_string();

    let ext = Path::new(&clean_name)
        .extension()
        .and_then(|e| e.to_str())
        .map(|e| e.to_ascii_lowercase())
        .unwrap_or_default();

    if !matches!(ext.as_str(), "jar" | "hmod" | "hshader" | "zip") {
        return Err(LaikaError::Validation(
            "Unsupported file type. Use .jar, .hmod, .hshader, or .zip".to_string(),
        ));
    }

    let bytes = BASE64_STANDARD
        .decode(data_base64.trim())
        .map_err(|e| LaikaError::Validation(format!("Invalid file data: {e}")))?;

    if bytes.is_empty() || bytes.len() > MAX_LOCAL_MOD_BYTES {
        return Err(LaikaError::Validation(
            "File is empty or exceeds the 256 MB limit".to_string(),
        ));
    }

    let resolved_type = match project_type.trim().to_ascii_lowercase().as_str() {
        "mod" | "plugin" | "shader" | "resourcepack" | "datapack" => {
            project_type.trim().to_ascii_lowercase()
        }
        _ => detect_local_content_type(&ext, &bytes),
    };

    let mut instance = state.load_instance(&instance_id).await?;
    let instance_dir = state.instance_dir(&instance_id)?;
    let folder = instance_dir.join(target_folder_for_type(&resolved_type));
    tokio::fs::create_dir_all(&folder).await?;
    tokio::fs::write(folder.join(&clean_name), &bytes).await?;

    let title = Path::new(&clean_name)
        .file_stem()
        .and_then(|s| s.to_str())
        .unwrap_or(&clean_name)
        .to_string();

    let new_entry = InstalledMod {
        project_id: format!("local-{}", &Uuid::new_v4().simple().to_string()[..12]),
        version_id: "local".to_string(),
        title,
        file_name: clean_name.clone(),
        project_type: resolved_type.clone(),
        enabled: true,
        is_local: true,
    };

    if let Some(existing) = instance
        .installed_mods
        .iter_mut()
        .find(|m| m.file_name == clean_name && m.project_type == resolved_type)
    {
        *existing = new_entry;
    } else {
        instance.installed_mods.push(new_entry);
    }

    state.save_instance(&instance).await?;
    Ok(instance)
}

pub fn detect_local_content_type(ext: &str, bytes: &[u8]) -> String {
    match ext {
        "hshader" => return "shader".to_string(),
        "hmod" => return "mod".to_string(),
        _ => {}
    }

    let Ok(mut archive) = ZipArchive::new(Cursor::new(bytes)) else {
        return if ext == "zip" {
            "resourcepack".to_string()
        } else {
            "mod".to_string()
        };
    };

    let mut has_shaders = false;
    let mut has_assets = false;
    let mut has_data = false;
    let mut has_mod_meta = false;
    let mut has_plugin_meta = false;

    for idx in 0..archive.len() {
        let Ok(entry) = archive.by_index(idx) else {
            continue;
        };
        let norm = entry.name().replace('\\', "/").to_ascii_lowercase();
        let trimmed = norm.trim_start_matches('/');
        let segments: Vec<&str> = trimmed.split('/').collect();

        if trimmed.ends_with("shaders.properties")
            || trimmed.ends_with(".fsh")
            || trimmed.ends_with(".vsh")
            || segments.iter().take(2).any(|&s| s == "shaders")
        {
            has_shaders = true;
        }
        if segments.iter().take(2).any(|&s| s == "assets") {
            has_assets = true;
        }
        if segments.iter().take(2).any(|&s| s == "data") {
            has_data = true;
        }
        if matches!(
            trimmed,
            "fabric.mod.json"
                | "quilt.mod.json"
                | "meta-inf/neoforge.mods.toml"
                | "meta-inf/mods.toml"
                | "mcmod.info"
        ) {
            has_mod_meta = true;
        }
        if matches!(
            trimmed,
            "plugin.yml" | "paper-plugin.yml" | "bungee.yml" | "velocity-plugin.json"
        ) {
            has_plugin_meta = true;
        }
    }

    if ext == "jar" {
        if has_mod_meta {
            "mod".to_string()
        } else if has_plugin_meta {
            "plugin".to_string()
        } else {
            "mod".to_string()
        }
    } else if has_shaders {
        "shader".to_string()
    } else if has_data && !has_assets {
        "datapack".to_string()
    } else {
        "resourcepack".to_string()
    }
}

#[tauri::command]
pub fn get_default_data_dir(state: State<'_, AppState>) -> String {
    state.base_dir.to_string_lossy().to_string()
}

#[tauri::command]
pub async fn pick_data_directory(initial_dir: Option<String>) -> LaikaResult<Option<String>> {
    tokio::task::spawn_blocking(move || open_folder_dialog(initial_dir.as_deref()))
        .await
        .map_err(|e| LaikaError::Other(e.to_string()))?
}

#[cfg(target_os = "windows")]
fn open_folder_dialog(initial_dir: Option<&str>) -> LaikaResult<Option<String>> {
    use std::os::windows::process::CommandExt;
    use std::process::Command;

    let escaped_initial = initial_dir
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(|s| s.replace('\'', "''"))
        .unwrap_or_default();

    let script = format!(
        "Add-Type -AssemblyName System.Windows.Forms; \
         $dlg = New-Object System.Windows.Forms.FolderBrowserDialog; \
         $dlg.Description = 'Select LaikaMC installation folder'; \
         $dlg.ShowNewFolderButton = $true; \
         if ('{escaped_initial}' -ne '' -and (Test-Path '{escaped_initial}')) {{ $dlg.SelectedPath = '{escaped_initial}' }}; \
         if ($dlg.ShowDialog() -eq [System.Windows.Forms.DialogResult]::OK) {{ Write-Output $dlg.SelectedPath }}"
    );

    let output = Command::new("powershell")
        .args(["-NoProfile", "-STA", "-Command", &script])
        .creation_flags(0x08000000)
        .output()
        .map_err(|e| LaikaError::Other(format!("Could not open folder picker: {e}")))?;

    let chosen = String::from_utf8_lossy(&output.stdout).trim().to_string();
    if chosen.is_empty() {
        Ok(None)
    } else {
        Ok(Some(chosen))
    }
}

#[cfg(not(target_os = "windows"))]
fn open_folder_dialog(_initial_dir: Option<&str>) -> LaikaResult<Option<String>> {
    Ok(None)
}

#[cfg(test)]
mod tests {
    use super::detect_local_content_type;
    use std::io::{Cursor, Write};
    use zip::write::SimpleFileOptions;
    use zip::ZipWriter;

    fn make_zip(entries: &[&str]) -> Vec<u8> {
        let mut buf = Cursor::new(Vec::new());
        {
            let mut zip = ZipWriter::new(&mut buf);
            let opts = SimpleFileOptions::default();
            for name in entries {
                zip.start_file(*name, opts).expect("start_file");
                zip.write_all(b"test").expect("write_all");
            }
            zip.finish().expect("finish");
        }
        buf.into_inner()
    }

    #[test]
    fn detects_shader_zip() {
        let bytes = make_zip(&["shaders/shaders.properties", "shaders/final.fsh"]);
        assert_eq!(detect_local_content_type("zip", &bytes), "shader");
    }

    #[test]
    fn detects_datapack_zip() {
        let bytes = make_zip(&["pack.mcmeta", "data/custom/recipes/test.json"]);
        assert_eq!(detect_local_content_type("zip", &bytes), "datapack");
    }

    #[test]
    fn detects_resourcepack_zip() {
        let bytes = make_zip(&["pack.mcmeta", "assets/minecraft/textures/block/stone.png"]);
        assert_eq!(detect_local_content_type("zip", &bytes), "resourcepack");
    }

    #[test]
    fn detects_plugin_and_mod_jars() {
        let plugin = make_zip(&["plugin.yml", "com/example/Main.class"]);
        assert_eq!(detect_local_content_type("jar", &plugin), "plugin");

        let fabric_mod = make_zip(&["fabric.mod.json", "net/example/Mod.class"]);
        assert_eq!(detect_local_content_type("jar", &fabric_mod), "mod");
    }
}
