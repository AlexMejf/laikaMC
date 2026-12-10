use crate::auth::elyby::login_elyby;
use crate::auth::microsoft::login_microsoft_browser;
use crate::auth::offline::validate_offline_username;
use crate::auth::skins::{
    apply_catalog_skin, read_custom_skin_base64, search_skin_catalog, upload_custom_skin,
    SkinCatalogItem,
};
use crate::error::{LaikaError, LaikaResult};
use crate::java::detector::{detect_java_installations, JavaInstallation};
use crate::modrinth::installer::target_folder_for_type;
use crate::state::{AppState, InstanceConfig, LauncherSettings, LoaderType};
use tauri::{AppHandle, State};
use uuid::Uuid;

#[tauri::command]
pub async fn list_instances(state: State<'_, AppState>) -> LaikaResult<Vec<InstanceConfig>> {
    state.list_instances().await
}

#[tauri::command]
pub async fn create_instance(
    state: State<'_, AppState>,
    name: String,
    mc_version: String,
    loader_type: LoaderType,
    loader_version: Option<String>,
    min_ram_mb: u32,
    max_ram_mb: u32,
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

    let id = format!("inst-{}", &Uuid::new_v4().simple().to_string()[..10]);
    let cfg = InstanceConfig {
        id: id.clone(),
        name: clean_name.to_string(),
        mc_version,
        loader_type,
        loader_version,
        min_ram_mb,
        max_ram_mb,
        java_path: None,
        installed_mods: Vec::new(),
        override_ram: false,
        jvm_args: None,
        window_width: None,
        window_height: None,
        fullscreen: false,
    };

    state.save_instance(&cfg).await?;

    let mut settings = state.settings.read().await.clone();
    if settings.active_instance_id.is_none() {
        settings.active_instance_id = Some(id);
        state.save_settings(settings).await?;
    }

    Ok(cfg)
}

#[tauri::command]
pub async fn delete_instance(state: State<'_, AppState>, instance_id: String) -> LaikaResult<()> {
    let dir = state.instance_dir(&instance_id)?;
    if dir.is_dir() {
        tokio::fs::remove_dir_all(&dir).await?;
    }
    let mut settings = state.settings.read().await.clone();
    if settings.active_instance_id.as_deref() == Some(instance_id.as_str()) {
        settings.active_instance_id = None;
        state.save_settings(settings).await?;
    }
    Ok(())
}

#[tauri::command]
pub async fn toggle_mod(
    state: State<'_, AppState>,
    instance_id: String,
    project_id: String,
    enabled: bool,
) -> LaikaResult<InstanceConfig> {
    let mut instance = state.load_instance(&instance_id).await?;
    let instance_dir = state.instance_dir(&instance_id)?;

    let target_mod = instance
        .installed_mods
        .iter_mut()
        .find(|m| m.project_id == project_id)
        .ok_or_else(|| LaikaError::Other("Mod not found in instance".to_string()))?;

    let folder = instance_dir.join(target_folder_for_type(&target_mod.project_type));
    let active_path = folder.join(&target_mod.file_name);
    let disabled_path = folder.join(format!("{}.disabled", target_mod.file_name));

    if enabled && disabled_path.is_file() {
        tokio::fs::rename(&disabled_path, &active_path).await?;
    } else if !enabled && active_path.is_file() {
        tokio::fs::rename(&active_path, &disabled_path).await?;
    }

    target_mod.enabled = enabled;
    state.save_instance(&instance).await?;
    Ok(instance)
}

#[tauri::command]
pub async fn remove_mod(
    state: State<'_, AppState>,
    instance_id: String,
    project_id: String,
) -> LaikaResult<InstanceConfig> {
    let mut instance = state.load_instance(&instance_id).await?;
    let instance_dir = state.instance_dir(&instance_id)?;

    if let Some(pos) = instance
        .installed_mods
        .iter()
        .position(|m| m.project_id == project_id)
    {
        let removed = instance.installed_mods.remove(pos);
        let folder = instance_dir.join(target_folder_for_type(&removed.project_type));
        let _ = tokio::fs::remove_file(folder.join(&removed.file_name)).await;
        let _ = tokio::fs::remove_file(folder.join(format!("{}.disabled", removed.file_name))).await;
        state.save_instance(&instance).await?;
    }

    Ok(instance)
}

#[tauri::command]
pub async fn get_settings(state: State<'_, AppState>) -> LaikaResult<LauncherSettings> {
    Ok(state.settings.read().await.clone())
}

#[tauri::command]
pub async fn save_settings(
    state: State<'_, AppState>,
    settings: LauncherSettings,
) -> LaikaResult<LauncherSettings> {
    if settings.offline_mode {
        validate_offline_username(&settings.offline_username)?;
    }
    if settings.default_min_ram_mb < 512
        || settings.default_max_ram_mb > 65536
        || settings.default_min_ram_mb > settings.default_max_ram_mb
    {
        return Err(LaikaError::Validation(
            "Invalid default RAM range (512MB - 65536MB)".to_string(),
        ));
    }
    state.save_settings(settings).await?;
    Ok(state.settings.read().await.clone())
}

#[tauri::command]
pub async fn detect_java(state: State<'_, AppState>) -> LaikaResult<Vec<JavaInstallation>> {
    let runtimes_dir = state.runtimes_dir();
    tokio::task::spawn_blocking(move || detect_java_installations(&runtimes_dir))
        .await
        .map_err(|e| LaikaError::Java(e.to_string()))
}

#[tauri::command]
pub async fn elyby_login(
    state: State<'_, AppState>,
    username_or_email: String,
    password: String,
) -> LaikaResult<LauncherSettings> {
    let session = login_elyby(&state, &username_or_email, &password).await?;
    let mut settings = state.settings.read().await.clone();
    settings.offline_mode = false;
    settings.elyby_session = Some(session);
    state.save_settings(settings).await?;
    Ok(state.settings.read().await.clone())
}

#[tauri::command]
pub async fn elyby_logout(state: State<'_, AppState>) -> LaikaResult<LauncherSettings> {
    let mut settings = state.settings.read().await.clone();
    settings.elyby_session = None;
    settings.offline_mode = true;
    state.save_settings(settings).await?;
    Ok(state.settings.read().await.clone())
}

#[tauri::command]
pub async fn search_skins(
    state: State<'_, AppState>,
    query: String,
    size: Option<u32>,
) -> LaikaResult<Vec<SkinCatalogItem>> {
    search_skin_catalog(&state, &query, size.unwrap_or(18)).await
}

#[tauri::command]
pub async fn apply_skin(
    state: State<'_, AppState>,
    texture_hash: String,
) -> LaikaResult<LauncherSettings> {
    apply_catalog_skin(&state, &texture_hash).await?;
    Ok(state.settings.read().await.clone())
}

#[tauri::command]
pub async fn upload_custom_skin_cmd(
    state: State<'_, AppState>,
    data_base64: String,
    variant: Option<String>,
) -> LaikaResult<LauncherSettings> {
    upload_custom_skin(&state, &data_base64, variant.as_deref().unwrap_or("classic")).await?;
    Ok(state.settings.read().await.clone())
}

#[tauri::command]
pub async fn get_custom_skin_base64(state: State<'_, AppState>) -> LaikaResult<Option<String>> {
    read_custom_skin_base64(&state).await
}

#[tauri::command]
pub async fn clear_launcher_data_and_cache(
    state: State<'_, AppState>,
) -> LaikaResult<LauncherSettings> {
    {
        let mut manifest_guard = state.manifest_cache.write().await;
        *manifest_guard = None;
    }
    {
        let mut horizon_guard = state.horizon_mods_cache.write().await;
        *horizon_guard = None;
    }

    let data_dir = state.data_dir();
    for folder in ["assets", "libraries", "versions"] {
        let dir = data_dir.join(folder);
        if dir.is_dir() {
            let _ = tokio::fs::remove_dir_all(&dir).await;
        }
        let _ = tokio::fs::create_dir_all(&dir).await;
    }

    let skin_path = state.base_dir.join("skin.png");
    if skin_path.is_file() {
        let _ = tokio::fs::remove_file(&skin_path).await;
    }

    let current_lang = state.settings.read().await.language.clone();
    let mut fresh = LauncherSettings::default();
    fresh.language = current_lang;
    state.save_settings(fresh).await?;
    Ok(state.settings.read().await.clone())
}

#[tauri::command]
pub async fn msa_browser_login(
    app: AppHandle,
    state: State<'_, AppState>,
    client_id: Option<String>,
) -> LaikaResult<LauncherSettings> {
    let session = login_microsoft_browser(&app, &state, client_id.as_deref()).await?;
    let mut settings = state.settings.read().await.clone();
    settings.offline_mode = false;
    settings.selected_skin_hash = None;
    settings.microsoft_client_id = Some(session.client_id.clone());
    settings.microsoft_session = Some(session);
    state.save_settings(settings).await?;
    Ok(state.settings.read().await.clone())
}

#[tauri::command]
pub async fn msa_logout(state: State<'_, AppState>) -> LaikaResult<LauncherSettings> {
    let mut settings = state.settings.read().await.clone();
    settings.microsoft_session = None;
    settings.selected_skin_hash = None;
    settings.offline_mode = false;
    state.save_settings(settings).await?;
    Ok(state.settings.read().await.clone())
}

#[tauri::command]
pub fn get_system_memory_mb() -> u32 {
    detect_total_ram_mb().unwrap_or(8192)
}

#[cfg(target_os = "windows")]
fn detect_total_ram_mb() -> Option<u32> {
    #[repr(C)]
    struct MemoryStatusEx {
        dw_length: u32,
        dw_memory_load: u32,
        ull_total_phys: u64,
        ull_avail_phys: u64,
        ull_total_page_file: u64,
        ull_avail_page_file: u64,
        ull_total_virtual: u64,
        ull_avail_virtual: u64,
        ull_avail_extended_virtual: u64,
    }

    extern "system" {
        fn GlobalMemoryStatusEx(lp_buffer: *mut MemoryStatusEx) -> i32;
    }

    let mut status = MemoryStatusEx {
        dw_length: std::mem::size_of::<MemoryStatusEx>() as u32,
        dw_memory_load: 0,
        ull_total_phys: 0,
        ull_avail_phys: 0,
        ull_total_page_file: 0,
        ull_avail_page_file: 0,
        ull_total_virtual: 0,
        ull_avail_virtual: 0,
        ull_avail_extended_virtual: 0,
    };

    let ok = unsafe { GlobalMemoryStatusEx(&mut status) };
    if ok != 0 {
        let mb = status.ull_total_phys / (1024 * 1024);
        Some(mb.min(u32::MAX as u64) as u32)
    } else {
        None
    }
}

#[cfg(not(target_os = "windows"))]
fn detect_total_ram_mb() -> Option<u32> {
    let meminfo = std::fs::read_to_string("/proc/meminfo").ok()?;
    for line in meminfo.lines() {
        if let Some(rest) = line.strip_prefix("MemTotal:") {
            let kb: u64 = rest.split_whitespace().next()?.parse().ok()?;
            return Some((kb / 1024).min(u32::MAX as u64) as u32);
        }
    }
    None
}
