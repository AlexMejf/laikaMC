use crate::auth::elyby::{
    ensure_authlib_injector, session_to_auth_profile, ELYBY_INJECTOR_API,
};
use crate::auth::microsoft::ensure_valid_ms_profile;
use crate::auth::offline::create_offline_profile;
use crate::auth::skins::{sync_skin_resourcepack, sync_skin_to_instance};
use crate::error::{LaikaError, LaikaResult};
use crate::java::runtime::resolve_java_for_version;
use crate::launcher::args::{build_launch_args, LaunchArgContext};
use crate::launcher::classpath::build_classpath;
use crate::launcher::runner::spawn_game_process;
use crate::loaders::fabric::resolve_fabric_loader;
use crate::loaders::forge::resolve_forge_loader;
use crate::loaders::horizon::launch_horizon_instance;
use crate::loaders::neoforge::resolve_neoforge_loader;
use crate::modrinth::installer::install_modrinth_project;
use crate::mojang::assets::download_assets;
use crate::mojang::downloader::ProgressEmitter;
use crate::mojang::libraries::resolve_and_download_libraries;
use crate::mojang::manifest::{ensure_client_jar, fetch_version_details};
use crate::state::{AppState, LoaderType};
use tauri::{AppHandle, State};

const CUSTOM_SKIN_LOADER_ID: &str = "idMHQ4n2";

#[tauri::command]
pub async fn launch_instance(
    app: AppHandle,
    state: State<'_, AppState>,
    instance_id: String,
    server_address: Option<String>,
) -> LaikaResult<u32> {
    let emitter = ProgressEmitter::new(app.clone());
    let settings = state.settings.read().await.clone();
    let instance = state.load_instance(&instance_id).await?;

    let use_elyby = !settings.offline_mode
        && settings.microsoft_session.is_none()
        && settings.elyby_session.is_some();

    let auth = if settings.offline_mode {
        create_offline_profile(&settings.offline_username)?
    } else if let Some(ms_session) = &settings.microsoft_session {
        ensure_valid_ms_profile(&state, ms_session).await?
    } else if let Some(session) = &settings.elyby_session {
        session_to_auth_profile(session)
    } else {
        return Err(LaikaError::Validation(
            "Sign in with Microsoft in your profile or enable Offline Mode.".to_string(),
        ));
    };

    let java_override = instance
        .java_path
        .as_deref()
        .or(settings.java_path_override.as_deref());

    if instance.loader_type == LoaderType::Horizon {
        if settings.discord_rpc_enabled {
            crate::discord::set_playing_presence(
                instance.name.clone(),
                instance.mc_version.clone(),
                "Horizon".to_string(),
                None,
            );
        }
        return launch_horizon_instance(
            app,
            &state,
            instance.id,
            &auth,
            java_override,
            settings.hide_on_launch,
            &emitter,
        )
        .await;
    }

    emitter.emit("Preparing", "Fetching Mojang manifest...", 0, 1);
    let details = fetch_version_details(&state, &instance.mc_version).await?;

    let required_java = details
        .java_version
        .as_ref()
        .map(|j| j.major_version)
        .unwrap_or(8);

    let java_bin =
        resolve_java_for_version(&state, required_java, java_override, Some(&emitter)).await?;

    let game_dir = state.instance_dir(&instance.id)?;
    let natives_dir = game_dir.join("natives");

    let client_jar = ensure_client_jar(&state, &details, Some(&emitter)).await?;
    let vanilla_jars =
        resolve_and_download_libraries(&state, &details.libraries, &natives_dir, Some(&emitter))
            .await?;
    download_assets(&state, &details.asset_index, Some(&emitter)).await?;

    let (main_class, loader_jars, mut extra_jvm, mut extra_game) = match instance.loader_type {
        LoaderType::Vanilla | LoaderType::Horizon => {
            (details.main_class.clone(), Vec::new(), Vec::new(), Vec::new())
        }
        LoaderType::Fabric => {
            let resolved = resolve_fabric_loader(
                &state,
                &instance.mc_version,
                instance.loader_version.as_deref(),
                &natives_dir,
                Some(&emitter),
            )
            .await?;
            (
                resolved.main_class,
                resolved.libraries,
                resolved.extra_jvm_args,
                resolved.extra_game_args,
            )
        }
        LoaderType::NeoForge => {
            let resolved = resolve_neoforge_loader(
                &state,
                &instance.mc_version,
                instance.loader_version.as_deref(),
                &java_bin,
                &natives_dir,
                Some(&emitter),
            )
            .await?;
            (
                resolved.main_class,
                resolved.libraries,
                resolved.extra_jvm_args,
                resolved.extra_game_args,
            )
        }
        LoaderType::Forge => {
            let resolved = resolve_forge_loader(
                &state,
                &instance.mc_version,
                instance.loader_version.as_deref(),
                &java_bin,
                &natives_dir,
                Some(&emitter),
            )
            .await?;
            (
                resolved.main_class,
                resolved.libraries,
                resolved.extra_jvm_args,
                resolved.extra_game_args,
            )
        }
    };

    if let Some(custom_jvm) = instance.jvm_args.as_deref() {
        for tok in custom_jvm.split_whitespace() {
            extra_jvm.push(tok.to_string());
        }
    }
    if instance.fullscreen {
        extra_game.push("--fullscreen".to_string());
    } else {
        if let Some(w) = instance.window_width.filter(|&v| v >= 320) {
            extra_game.push("--width".to_string());
            extra_game.push(w.to_string());
        }
        if let Some(h) = instance.window_height.filter(|&v| v >= 240) {
            extra_game.push("--height".to_string());
            extra_game.push(h.to_string());
        }
    }

    if let Some(addr) = server_address
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
    {
        if is_mc_1_20_or_newer(&instance.mc_version) {
            extra_game.push("--quickPlayMultiplayer".to_string());
            extra_game.push(addr.to_string());
        } else {
            let (host, port) = split_host_port(addr);
            extra_game.push("--server".to_string());
            extra_game.push(host.to_string());
            extra_game.push("--port".to_string());
            extra_game.push(port.to_string());
        }
    }

    if use_elyby {
        let injector_jar = ensure_authlib_injector(&state, Some(&emitter)).await?;
        extra_jvm.push(format!(
            "-javaagent:{}={}",
            injector_jar.to_string_lossy(),
            ELYBY_INJECTOR_API
        ));
    } else if settings.offline_mode
        && settings.offline_skins_enabled
        && matches!(
            instance.loader_type,
            LoaderType::Fabric | LoaderType::NeoForge | LoaderType::Forge
        )
    {
        if !instance
            .installed_mods
            .iter()
            .any(|m| m.project_id == CUSTOM_SKIN_LOADER_ID)
        {
            let _ = install_modrinth_project(
                &state,
                &instance.id,
                CUSTOM_SKIN_LOADER_ID,
                None,
                Some(&emitter),
            )
            .await;
        }
        let _ = sync_skin_to_instance(&state, &game_dir, &auth.username).await;
    } else if settings.offline_mode
        && settings.offline_skins_enabled
        && instance.loader_type == LoaderType::Vanilla
    {
        let _ = sync_skin_resourcepack(&state, &game_dir).await;
    }

    let classpath = build_classpath(&loader_jars, &vanilla_jars, &client_jar);

    let (min_ram_mb, max_ram_mb) = if instance.override_ram {
        (Some(instance.min_ram_mb), Some(instance.max_ram_mb))
    } else if settings.custom_ram_enabled {
        (
            Some(settings.default_min_ram_mb),
            Some(settings.default_max_ram_mb),
        )
    } else {
        (None, None)
    };

    let arg_ctx = LaunchArgContext {
        details: &details,
        auth: &auth,
        game_dir: &game_dir,
        assets_dir: &state.assets_dir(),
        libraries_dir: &state.libraries_dir(),
        natives_dir: &natives_dir,
        classpath: &classpath,
        main_class: &main_class,
        min_ram_mb,
        max_ram_mb,
        extra_jvm_args: &extra_jvm,
        extra_game_args: &extra_game,
    };

    let args = build_launch_args(&arg_ctx);
    emitter.emit("Launching", "Starting Minecraft...", 1, 1);

    let pid = spawn_game_process(
        app.clone(),
        instance.id.clone(),
        &java_bin,
        &game_dir,
        &args,
        settings.hide_on_launch,
    )
    .await?;

    if settings.discord_rpc_enabled {
        let loader_str = format!("{:?}", instance.loader_type);
        crate::discord::set_playing_presence(
            instance.name,
            instance.mc_version,
            loader_str,
            server_address,
        );
    }

    if settings.hide_on_launch {
        crate::hide_main_window(&app);
    }

    Ok(pid)
}

fn is_mc_1_20_or_newer(mc_version: &str) -> bool {
    let mut parts = mc_version.split('.');
    let major = parts.next().and_then(|s| s.parse::<u32>().ok()).unwrap_or(1);
    let minor = parts.next().and_then(|s| s.parse::<u32>().ok()).unwrap_or(0);
    major > 1 || (major == 1 && minor >= 20)
}

fn split_host_port(addr: &str) -> (&str, &str) {
    match addr.rsplit_once(':') {
        Some((h, p)) if !h.is_empty() && p.chars().all(|c| c.is_ascii_digit()) => (h, p),
        _ => (addr, "25565"),
    }
}
