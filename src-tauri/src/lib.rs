pub mod auth;
pub mod commands;
pub mod config_code;
pub mod discord;
pub mod error;
pub mod java;
pub mod launcher;
pub mod loaders;
pub mod modrinth;
pub mod mojang;
pub mod p2p;
pub mod state;

use crate::state::AppState;
use tauri::menu::{Menu, MenuItem};
use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
use tauri::Manager;

pub fn show_main_window(app: &tauri::AppHandle) {
    if let Some(win) = app.get_webview_window("main") {
        let _ = win.show();
        let _ = win.unminimize();
        let _ = win.set_focus();
    }
}

pub fn hide_main_window(app: &tauri::AppHandle) {
    if let Some(win) = app.get_webview_window("main") {
        let _ = win.hide();
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let app_state = match AppState::initialize() {
        Ok(state) => state,
        Err(err) => {
            eprintln!("Fatal error initializing LaikaMC: {err}");
            std::process::exit(1);
        }
    };

    if let Err(err) = tauri::Builder::default()
        .plugin(tauri_plugin_single_instance::init(|app, _argv, _cwd| {
            show_main_window(app);
        }))
        .manage(app_state)
        .setup(|app| {
            let show_item = MenuItem::with_id(app, "show", "Show LaikaMC", true, None::<&str>)?;
            let quit_item = MenuItem::with_id(app, "quit", "Quit", true, None::<&str>)?;
            let menu = Menu::with_items(app, &[&show_item, &quit_item])?;

            let mut tray_builder = TrayIconBuilder::new()
                .menu(&menu)
                .tooltip("LaikaMC")
                .show_menu_on_left_click(false)
                .on_menu_event(|app_handle, event| match event.id.as_ref() {
                    "show" => show_main_window(app_handle),
                    "quit" => app_handle.exit(0),
                    _ => {}
                })
                .on_tray_icon_event(|tray, event| {
                    if let TrayIconEvent::Click {
                        button: MouseButton::Left,
                        button_state: MouseButtonState::Up,
                        ..
                    } = event
                    {
                        show_main_window(tray.app_handle());
                    }
                });

            if let Some(icon) = app.default_window_icon() {
                tray_builder = tray_builder.icon(icon.clone());
            }

            let _ = tray_builder.build(app)?;
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            commands::versions::get_minecraft_versions,
            commands::versions::get_fabric_versions,
            commands::versions::get_neoforge_versions,
            commands::versions::get_forge_versions,
            commands::instances::list_instances,
            commands::instances::create_instance,
            commands::instances::delete_instance,
            commands::instances::toggle_mod,
            commands::instances::remove_mod,
            commands::local_mods::import_local_mod,
            commands::local_mods::get_default_data_dir,
            commands::local_mods::pick_data_directory,
            commands::instance_tools::open_instance_folder,
            commands::instance_tools::open_instance_file,
            commands::instance_tools::update_instance,
            commands::instance_tools::duplicate_instance,
            commands::instance_tools::list_instance_worlds,
            commands::instance_tools::backup_instance_world,
            commands::instance_tools::list_instance_screenshots,
            commands::mod_updates::update_instance_mods,
            commands::mod_updates::import_mrpack_file,
            commands::mod_updates::install_modpack_project,
            commands::updater::check_launcher_update,
            commands::updater::install_launcher_update,
            commands::updater::check_horizon_update,
            commands::updater::reset_horizon_runtime,
            commands::updater::upload_crash_log,
            commands::instances::get_settings,
            commands::instances::save_settings,
            commands::instances::detect_java,
            commands::instances::elyby_login,
            commands::instances::elyby_logout,
            commands::instances::search_skins,
            commands::instances::apply_skin,
            commands::instances::upload_custom_skin_cmd,
            commands::instances::get_custom_skin_base64,
            commands::instances::clear_launcher_data_and_cache,
            commands::instances::msa_browser_login,
            commands::instances::msa_logout,
            commands::instances::get_system_memory_mb,
            commands::launch::launch_instance,
            commands::modrinth::search_modrinth,
            commands::modrinth::get_project_all_versions,
            commands::modrinth::install_modrinth_mod,
            commands::config_code::export_config_code,
            commands::config_code::preview_config_code,
            commands::config_code::import_config_code_cmd,
            commands::p2p::get_p2p_status,
            commands::p2p::scan_lan_worlds,
            commands::p2p::start_p2p_host,
            commands::p2p::join_p2p_room,
            commands::p2p::stop_p2p_session,
        ])
        .run(tauri::generate_context!())
    {
        eprintln!("Error running LaikaMC: {err}");
        std::process::exit(1);
    }
}
