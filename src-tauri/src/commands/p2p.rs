use crate::error::LaikaResult;
use crate::p2p::lan_discovery;
use crate::p2p::tunnel;
use crate::p2p::{DetectedLanWorld, P2pStatus};
use crate::state::AppState;
use tauri::{AppHandle, Emitter, State};

#[tauri::command]
pub async fn get_p2p_status(state: State<'_, AppState>) -> LaikaResult<P2pStatus> {
    Ok(state.p2p.status().await)
}

#[tauri::command]
pub async fn scan_lan_worlds() -> LaikaResult<Vec<DetectedLanWorld>> {
    lan_discovery::scan_lan_worlds(1900).await
}

#[tauri::command]
pub async fn start_p2p_host(
    app: AppHandle,
    state: State<'_, AppState>,
    world_name: String,
    port: u16,
) -> LaikaResult<P2pStatus> {
    let custom_relay = state.settings.read().await.p2p_custom_relay_url.clone();
    tunnel::start_hosting(state.p2p.clone(), app, world_name, port, custom_relay).await
}

#[tauri::command]
pub async fn join_p2p_room(
    app: AppHandle,
    state: State<'_, AppState>,
    room_code: String,
) -> LaikaResult<P2pStatus> {
    let custom_relay = state.settings.read().await.p2p_custom_relay_url.clone();
    tunnel::join_room(state.p2p.clone(), app, room_code, custom_relay).await
}

#[tauri::command]
pub async fn stop_p2p_session(
    app: AppHandle,
    state: State<'_, AppState>,
) -> LaikaResult<P2pStatus> {
    let status = state.p2p.stop().await;
    let _ = app.emit("p2p-status", &status);
    Ok(status)
}
