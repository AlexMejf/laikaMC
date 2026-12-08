use crate::auth::skins::sync_skin_resourcepack;
use crate::auth::AuthProfile;
use crate::error::{LaikaError, LaikaResult};
use crate::java::runtime::resolve_java_for_version;
use crate::launcher::runner::spawn_game_process;
use crate::mojang::assets::download_assets;
use crate::mojang::downloader::{download_single, DownloadTask, ProgressEmitter};
use crate::mojang::libraries::resolve_and_download_libraries;
use crate::mojang::manifest::{ensure_client_jar, ensure_server_jar, VersionDetails};
use crate::state::AppState;
use serde::Deserialize;
use sha2::{Digest, Sha256};
use std::io::Read;
use std::path::{Path, PathBuf};
use tauri::AppHandle;
use tokio::process::Command;

const HORIZON_NIGHTLY_BASE: &str = "https://dl.playhorizon.dev/nightly";

#[derive(Debug, Deserialize)]
struct ResearchLock {
    minecraft: HorizonMinecraftLock,
}

#[derive(Debug, Deserialize)]
struct HorizonMinecraftLock {
    version: String,
    manifest_sha1: String,
    java_major: u32,
}

fn platform_archive_name() -> &'static str {
    if cfg!(all(target_os = "windows", target_arch = "aarch64")) {
        "horizon-windows-arm64.zip"
    } else if cfg!(target_os = "windows") {
        "horizon-windows-x64.zip"
    } else if cfg!(all(target_os = "macos", target_arch = "aarch64")) {
        "horizon-macos-arm64.zip"
    } else {
        "horizon-macos-x64.zip"
    }
}

fn platform_folder_name() -> &'static str {
    platform_archive_name()
        .strip_suffix(".zip")
        .unwrap_or("horizon-windows-x64")
}

fn binary_name(base: &str) -> String {
    if cfg!(target_os = "windows") {
        format!("{base}.exe")
    } else {
        base.to_string()
    }
}

pub async fn launch_horizon_instance(
    app: AppHandle,
    state: &AppState,
    instance_id: String,
    auth: &AuthProfile,
    java_override: Option<&str>,
    hide_on_launch: bool,
    emitter: &ProgressEmitter,
) -> LaikaResult<u32> {
    let horizon_root = ensure_horizon_runtime(state, emitter).await?;
    let lock = read_research_lock(&horizon_root).await?;

    emitter.emit(
        "Rust Edition",
        &format!("Verificando archivos base de MC {}...", lock.minecraft.version),
        0,
        4,
    );
    let pinned_manifest_path = horizon_root
        .join(".local")
        .join("minecraft")
        .join(&lock.minecraft.version)
        .join("manifest.json");
    let pinned_manifest_url = format!(
        "https://piston-meta.mojang.com/v1/packages/{}/{}.json",
        lock.minecraft.manifest_sha1, lock.minecraft.version
    );
    download_single(
        &state.http,
        &DownloadTask {
            url: pinned_manifest_url,
            dest: pinned_manifest_path.clone(),
            sha1: Some(lock.minecraft.manifest_sha1.clone()),
            sha512: None,
            label: format!("{}.json", lock.minecraft.version),
        },
    )
    .await?;

    let raw_manifest = tokio::fs::read_to_string(&pinned_manifest_path).await?;
    let details: VersionDetails = serde_json::from_str(&raw_manifest)?;
    let _client_jar = ensure_client_jar(state, &details, Some(emitter)).await?;
    let server_jar = ensure_server_jar(state, &details, Some(emitter)).await?;
    let natives_dir = state.instance_dir(&instance_id)?.join("natives");
    let _libs =
        resolve_and_download_libraries(state, &details.libraries, &natives_dir, Some(emitter))
            .await?;
    download_assets(state, &details.asset_index, Some(emitter)).await?;

    let resources_dir = state
        .runtimes_dir()
        .join("horizon")
        .join("resources")
        .join(&lock.minecraft.version);

    let prepare_bin = horizon_root.join(binary_name("horizon-prepare"));
    let already_prepared = check_resources_ready(&prepare_bin, &horizon_root, &resources_dir).await;

    if !already_prepared {
        let java_bin = resolve_java_for_version(
            state,
            lock.minecraft.java_major,
            java_override,
            Some(emitter),
        )
        .await?;

        let java_home = java_bin
            .parent()
            .and_then(|p| p.parent())
            .ok_or_else(|| LaikaError::Java("No se pudo determinar JAVA_HOME".to_string()))?;

        run_horizon_prepare(
            &prepare_bin,
            &horizon_root,
            &state.base_dir,
            &pinned_manifest_path,
            &server_jar,
            &resources_dir,
            java_home,
            emitter,
        )
        .await?;
    }

    let client_bin = horizon_root.join(binary_name("horizon-client"));
    if !client_bin.is_file() {
        return Err(LaikaError::Launch(format!(
            "No se encontró horizon-client en {}",
            client_bin.display()
        )));
    }

    let game_dir = state.instance_dir(&instance_id)?;
    let _ = sync_skin_resourcepack(state, &game_dir).await;
    let args = vec![
        "--resources".to_string(),
        resources_dir.to_string_lossy().to_string(),
        "--game-dir".to_string(),
        game_dir.to_string_lossy().to_string(),
        "--home".to_string(),
        game_dir.to_string_lossy().to_string(),
        "--name".to_string(),
        auth.username.clone(),
    ];

    emitter.emit("Lanzando", "Iniciando Minecraft Rust Edition...", 1, 1);

    let pid = spawn_game_process(
        app.clone(),
        instance_id,
        &client_bin,
        &game_dir,
        &args,
        hide_on_launch,
    )
    .await?;

    if hide_on_launch {
        crate::hide_main_window(&app);
    }

    Ok(pid)
}

async fn ensure_horizon_runtime(
    state: &AppState,
    emitter: &ProgressEmitter,
) -> LaikaResult<PathBuf> {
    let base = state.runtimes_dir().join("horizon");
    let extracted_root = base.join(platform_folder_name());
    let client_bin = extracted_root.join(binary_name("horizon-client"));
    let prepare_bin = extracted_root.join(binary_name("horizon-prepare"));

    if client_bin.is_file() && prepare_bin.is_file() {
        return Ok(extracted_root);
    }

    let archive_name = platform_archive_name();
    emitter.emit("Rust Edition", "Consultando versión oficial...", 0, 3);

    let expected_sha256 = fetch_expected_sha256(state, archive_name).await.ok();
    let archive_url = format!("{HORIZON_NIGHTLY_BASE}/{archive_name}");

    emitter.emit(
        "Rust Edition",
        &format!("Descargando {archive_name}..."),
        1,
        3,
    );

    let bytes = state
        .http
        .get(&archive_url)
        .send()
        .await?
        .error_for_status()?
        .bytes()
        .await?;

    if let Some(expected) = expected_sha256 {
        let mut hasher = Sha256::new();
        hasher.update(&bytes);
        let actual = hex::encode(hasher.finalize());
        if !actual.eq_ignore_ascii_case(&expected) {
            return Err(LaikaError::HashMismatch {
                file: archive_name.to_string(),
                expected,
                actual,
            });
        }
    }

    emitter.emit("Rust Edition", "Extrayendo binarios de Horizon...", 2, 3);
    tokio::fs::create_dir_all(&base).await?;
    let zip_path = base.join(archive_name);
    tokio::fs::write(&zip_path, &bytes).await?;

    let zip_clone = zip_path.clone();
    let dest_clone = base.clone();
    tokio::task::spawn_blocking(move || extract_zip(&zip_clone, &dest_clone))
        .await
        .map_err(|e| LaikaError::Launch(e.to_string()))??;

    let _ = tokio::fs::remove_file(&zip_path).await;
    emitter.emit("Rust Edition", "Horizon descargado", 3, 3);

    if client_bin.is_file() {
        Ok(extracted_root)
    } else {
        Err(LaikaError::Launch(
            "No se encontró horizon-client tras extraer el paquete".to_string(),
        ))
    }
}

async fn fetch_expected_sha256(state: &AppState, archive_name: &str) -> LaikaResult<String> {
    let url = format!("{HORIZON_NIGHTLY_BASE}/SHA256SUMS");
    let text = state
        .http
        .get(&url)
        .send()
        .await?
        .error_for_status()?
        .text()
        .await?;

    for line in text.lines() {
        let mut parts = line.split_whitespace();
        if let (Some(hash), Some(name)) = (parts.next(), parts.next()) {
            if name == archive_name {
                return Ok(hash.to_string());
            }
        }
    }
    Err(LaikaError::Other("SHA256 no encontrado".to_string()))
}

async fn read_research_lock(horizon_root: &Path) -> LaikaResult<ResearchLock> {
    let path = horizon_root.join("research-lock.json");
    let raw = tokio::fs::read_to_string(&path).await?;
    Ok(serde_json::from_str(&raw)?)
}

async fn check_resources_ready(
    prepare_bin: &Path,
    horizon_root: &Path,
    resources_dir: &Path,
) -> bool {
    let mut cmd = Command::new(prepare_bin);
    cmd.current_dir(horizon_root)
        .arg("--check")
        .arg("--output")
        .arg(resources_dir);

    #[cfg(target_os = "windows")]
    {
        cmd.creation_flags(0x08000000);
    }

    cmd.output()
        .await
        .map(|out| out.status.success())
        .unwrap_or(false)
}

async fn run_horizon_prepare(
    prepare_bin: &Path,
    horizon_root: &Path,
    minecraft_dir: &Path,
    version_json: &Path,
    server_jar: &Path,
    resources_dir: &Path,
    java_home: &Path,
    emitter: &ProgressEmitter,
) -> LaikaResult<()> {
    emitter.emit(
        "Rust Edition",
        "Preparando texturas y sonidos desde Mojang (solo la primera vez)...",
        1,
        2,
    );

    let mut cmd = Command::new(prepare_bin);
    cmd.current_dir(horizon_root)
        .arg("--prepare")
        .arg("--complete")
        .arg("--version-json")
        .arg(version_json)
        .arg("--server-jar")
        .arg(server_jar)
        .arg("--minecraft-dir")
        .arg(minecraft_dir)
        .arg("--output")
        .arg(resources_dir)
        .arg("--java-home")
        .arg(java_home);

    #[cfg(target_os = "windows")]
    {
        cmd.creation_flags(0x08000000);
    }

    let output = cmd.output().await.map_err(|e| {
        LaikaError::Launch(format!("No se pudo ejecutar horizon-prepare: {e}"))
    })?;

    if !output.status.success() {
        let stderr = String::from_utf8_lossy(&output.stderr);
        let stdout = String::from_utf8_lossy(&output.stdout);
        let detail = if stderr.trim().is_empty() {
            stdout.lines().rev().take(6).collect::<Vec<_>>().join(" | ")
        } else {
            stderr.lines().rev().take(6).collect::<Vec<_>>().join(" | ")
        };
        return Err(LaikaError::Launch(format!(
            "Error al preparar recursos de Rust Edition: {detail}"
        )));
    }

    emitter.emit("Rust Edition", "Recursos preparados", 2, 2);
    Ok(())
}

fn extract_zip(zip_path: &Path, dest_dir: &Path) -> LaikaResult<()> {
    let file = std::fs::File::open(zip_path)?;
    let mut archive = zip::ZipArchive::new(file)?;
    for i in 0..archive.len() {
        let mut entry = archive.by_index(i)?;
        let Some(enclosed) = entry.enclosed_name().map(|p| p.to_path_buf()) else {
            continue;
        };
        let out_path = dest_dir.join(enclosed);
        if entry.is_dir() {
            std::fs::create_dir_all(&out_path)?;
            continue;
        }
        if let Some(parent) = out_path.parent() {
            std::fs::create_dir_all(parent)?;
        }
        let mut buf = Vec::new();
        entry.read_to_end(&mut buf)?;
        std::fs::write(&out_path, buf)?;
    }
    Ok(())
}
