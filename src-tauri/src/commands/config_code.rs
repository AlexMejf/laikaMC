use crate::config_code::decoder::{decode_config_code, import_config_code};
use crate::config_code::encoder::{build_payload_from_instance, encode_config_code};
use crate::config_code::schema::ConfigCodePayload;
use crate::error::LaikaResult;
use crate::mojang::downloader::ProgressEmitter;
use crate::state::{AppState, InstanceConfig};
use tauri::{AppHandle, State};

#[tauri::command]
pub async fn export_config_code(
    state: State<'_, AppState>,
    instance_id: String,
) -> LaikaResult<String> {
    let instance = state.load_instance(&instance_id).await?;
    let dir = state.instance_dir(&instance_id)?;
    let payload = build_payload_from_instance(&instance, &dir).await;
    encode_config_code(&payload)
}

#[tauri::command]
pub async fn preview_config_code(code: String) -> LaikaResult<ConfigCodePayload> {
    decode_config_code(&code)
}

#[tauri::command]
pub async fn import_config_code_cmd(
    app: AppHandle,
    state: State<'_, AppState>,
    code: String,
    instance_name: String,
) -> LaikaResult<InstanceConfig> {
    let emitter = ProgressEmitter::new(app);
    import_config_code(&state, &code, &instance_name, Some(&emitter)).await
}
