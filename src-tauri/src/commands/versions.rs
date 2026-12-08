use crate::error::LaikaResult;
use crate::loaders::fabric::{fetch_fabric_versions, FabricLoaderInfo};
use crate::loaders::forge::fetch_forge_versions;
use crate::loaders::neoforge::fetch_neoforge_versions;
use crate::mojang::manifest::{fetch_manifest, VersionManifest};
use crate::state::AppState;
use tauri::State;

#[tauri::command]
pub async fn get_minecraft_versions(
    state: State<'_, AppState>,
    force_refresh: bool,
) -> LaikaResult<VersionManifest> {
    fetch_manifest(&state, force_refresh).await
}

#[tauri::command]
pub async fn get_fabric_versions(
    state: State<'_, AppState>,
    mc_version: String,
) -> LaikaResult<Vec<FabricLoaderInfo>> {
    fetch_fabric_versions(&state, &mc_version).await
}

#[tauri::command]
pub async fn get_neoforge_versions(
    state: State<'_, AppState>,
    mc_version: String,
) -> LaikaResult<Vec<String>> {
    fetch_neoforge_versions(&state, &mc_version).await
}

#[tauri::command]
pub async fn get_forge_versions(
    state: State<'_, AppState>,
    mc_version: String,
) -> LaikaResult<Vec<String>> {
    fetch_forge_versions(&state, &mc_version).await
}
