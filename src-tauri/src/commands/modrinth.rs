use crate::error::LaikaResult;
use crate::loaders::horizon_mods::{install_horizon_mod, search_horizon_mods};
use crate::modrinth::client::{get_project_versions, search_projects};
use crate::modrinth::installer::install_modrinth_project;
use crate::modrinth::models::{ModrinthSearchResponse, ModrinthVersion};
use crate::mojang::downloader::ProgressEmitter;
use crate::state::{AppState, InstalledMod, LoaderType};
use tauri::{AppHandle, State};

#[tauri::command]
pub async fn get_project_all_versions(
    state: State<'_, AppState>,
    project_id: String,
) -> LaikaResult<Vec<ModrinthVersion>> {
    get_project_versions(&state, &project_id, None, None).await
}

#[tauri::command]
pub async fn search_modrinth(
    state: State<'_, AppState>,
    query: String,
    project_type: String,
    mc_version: Option<String>,
    loader: Option<String>,
    limit: Option<u32>,
    offset: Option<u32>,
) -> LaikaResult<ModrinthSearchResponse> {
    if loader.as_deref() == Some("horizon") {
        return search_horizon_mods(
            &state,
            &query,
            &project_type,
            limit.unwrap_or(20),
            offset.unwrap_or(0),
        )
        .await;
    }

    search_projects(
        &state,
        &query,
        &project_type,
        mc_version.as_deref(),
        loader.as_deref(),
        limit.unwrap_or(20),
        offset.unwrap_or(0),
    )
    .await
}

#[tauri::command]
pub async fn install_modrinth_mod(
    app: AppHandle,
    state: State<'_, AppState>,
    instance_id: String,
    project_id: String,
    version_id: Option<String>,
) -> LaikaResult<Vec<InstalledMod>> {
    let emitter = ProgressEmitter::new(app);
    let instance = state.load_instance(&instance_id).await?;
    if instance.loader_type == LoaderType::Horizon {
        return install_horizon_mod(&state, &instance_id, &project_id, Some(&emitter)).await;
    }

    install_modrinth_project(
        &state,
        &instance_id,
        &project_id,
        version_id.as_deref(),
        Some(&emitter),
    )
    .await
}
