use crate::error::{LaikaError, LaikaResult};
use crate::modrinth::client::{get_project_versions, get_version_by_id};
use crate::modrinth::installer::{install_modrinth_project, target_folder_for_type};
use crate::modrinth::modpack::install_mrpack_bytes;
use crate::mojang::downloader::ProgressEmitter;
use crate::state::{AppState, InstanceConfig, LoaderType};
use base64::engine::general_purpose::STANDARD as BASE64_STANDARD;
use base64::Engine;
use serde::Serialize;
use tauri::{AppHandle, State};

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ModUpdateSummary {
    pub checked: usize,
    pub updated: usize,
    pub updated_names: Vec<String>,
}

#[tauri::command]
pub async fn update_instance_mods(
    app: AppHandle,
    state: State<'_, AppState>,
    instance_id: String,
) -> LaikaResult<ModUpdateSummary> {
    let instance = state.load_instance(&instance_id).await?;
    let instance_dir = state.instance_dir(&instance_id)?;
    let emitter = ProgressEmitter::new(app);

    let loader_filter = match instance.loader_type {
        LoaderType::Fabric => Some("fabric"),
        LoaderType::NeoForge => Some("neoforge"),
        LoaderType::Forge => Some("forge"),
        LoaderType::Vanilla | LoaderType::Horizon => None,
    };

    if instance.loader_type == LoaderType::Horizon {
        return Ok(ModUpdateSummary {
            checked: 0,
            updated: 0,
            updated_names: Vec::new(),
        });
    }

    let tracked: Vec<_> = instance
        .installed_mods
        .iter()
        .filter(|m| !m.is_local && !m.project_id.starts_with("local-") && !m.project_id.starts_with("pack-"))
        .cloned()
        .collect();

    let total = tracked.len();
    let mut updated_names = Vec::new();

    for (idx, m) in tracked.iter().enumerate() {
        emitter.emit("Updating", &m.title, idx + 1, total.max(1));
        let loader_arg = if m.project_type == "mod" {
            loader_filter
        } else {
            None
        };
        let versions = match get_project_versions(
            &state,
            &m.project_id,
            Some(&instance.mc_version),
            loader_arg,
        )
        .await
        {
            Ok(v) => v,
            Err(_) => continue,
        };

        let Some(latest) = versions.into_iter().next() else {
            continue;
        };

        if latest.id == m.version_id {
            continue;
        }

        let old_folder = instance_dir.join(target_folder_for_type(&m.project_type));
        let _ = tokio::fs::remove_file(old_folder.join(&m.file_name)).await;
        let _ = tokio::fs::remove_file(old_folder.join(format!("{}.disabled", m.file_name))).await;

        if install_modrinth_project(
            &state,
            &instance_id,
            &m.project_id,
            Some(&latest.id),
            Some(&emitter),
        )
        .await
        .is_ok()
        {
            updated_names.push(m.title.clone());
        }
    }

    Ok(ModUpdateSummary {
        checked: total,
        updated: updated_names.len(),
        updated_names,
    })
}

#[tauri::command]
pub async fn import_mrpack_file(
    app: AppHandle,
    state: State<'_, AppState>,
    data_base64: String,
    custom_name: Option<String>,
) -> LaikaResult<InstanceConfig> {
    let bytes = BASE64_STANDARD
        .decode(data_base64.trim())
        .map_err(|e| LaikaError::Validation(format!("Invalid .mrpack data: {e}")))?;
    let emitter = ProgressEmitter::new(app);
    install_mrpack_bytes(&state, &bytes, custom_name.as_deref(), Some(&emitter)).await
}

#[tauri::command]
pub async fn install_modpack_project(
    app: AppHandle,
    state: State<'_, AppState>,
    project_id: String,
    version_id: Option<String>,
    custom_name: Option<String>,
) -> LaikaResult<InstanceConfig> {
    let emitter = ProgressEmitter::new(app);
    emitter.emit("Modpack", "Fetching modpack version...", 0, 1);

    let version = if let Some(vid) = version_id.as_deref().filter(|s| !s.trim().is_empty()) {
        get_version_by_id(&state, vid).await?
    } else {
        let list = get_project_versions(&state, &project_id, None, None).await?;
        list.into_iter().next().ok_or_else(|| {
            LaikaError::VersionNotFound("No downloadable version found for this modpack".to_string())
        })?
    };

    let file = version
        .files
        .iter()
        .find(|f| f.primary || f.filename.ends_with(".mrpack"))
        .or_else(|| version.files.first())
        .ok_or_else(|| LaikaError::Other("Modpack version has no .mrpack file".to_string()))?;

    emitter.emit("Modpack", &format!("Downloading {}", file.filename), 0, 1);
    let resp = state.http.get(&file.url).send().await?.error_for_status()?;
    let bytes = resp.bytes().await?;

    install_mrpack_bytes(&state, &bytes, custom_name.as_deref(), Some(&emitter)).await
}
