use crate::error::{LaikaError, LaikaResult};
use crate::java::detector::{
    detect_java_installations, find_java_bin_in_dir, java_binary_name, probe_java_version,
};
use crate::mojang::downloader::ProgressEmitter;
use crate::state::AppState;
use serde::Deserialize;
use sha2::{Digest, Sha256};
use std::io::Read;
use std::path::{Path, PathBuf};

#[derive(Debug, Deserialize)]
struct AdoptiumAssetResponse {
    binary: AdoptiumBinary,
}

#[derive(Debug, Deserialize)]
struct AdoptiumBinary {
    package: AdoptiumPackage,
}

#[derive(Debug, Deserialize)]
struct AdoptiumPackage {
    name: String,
    link: String,
    checksum: Option<String>,
}

fn adoptium_os() -> &'static str {
    if cfg!(target_os = "windows") {
        "windows"
    } else if cfg!(target_os = "macos") {
        "mac"
    } else {
        "linux"
    }
}

fn adoptium_arch() -> &'static str {
    if cfg!(target_arch = "aarch64") {
        "aarch64"
    } else if cfg!(target_arch = "x86") {
        "x32"
    } else {
        "x64"
    }
}

pub async fn resolve_java_for_version(
    state: &AppState,
    required_major: u32,
    override_path: Option<&str>,
    emitter: Option<&ProgressEmitter>,
) -> LaikaResult<PathBuf> {
    if let Some(custom) = override_path.filter(|s| !s.trim().is_empty()) {
        let p = PathBuf::from(custom);
        if p.is_file() {
            return Ok(p);
        }
        return Err(LaikaError::Java(format!(
            "La ruta de Java configurada no existe: {custom}"
        )));
    }

    let runtimes_dir = state.runtimes_dir();
    let detected = tokio::task::spawn_blocking({
        let dir = runtimes_dir.clone();
        move || detect_java_installations(&dir)
    })
    .await
    .map_err(|e| LaikaError::Java(e.to_string()))?;

    if let Some(exact) = detected.iter().find(|j| j.major_version == required_major) {
        return Ok(PathBuf::from(&exact.path));
    }

    if required_major >= 17 {
        if let Some(newer) = detected.iter().find(|j| j.major_version >= required_major) {
            return Ok(PathBuf::from(&newer.path));
        }
    }

    download_adoptium_jre(state, required_major, emitter).await
}

pub async fn download_adoptium_jre(
    state: &AppState,
    major: u32,
    emitter: Option<&ProgressEmitter>,
) -> LaikaResult<PathBuf> {
    let target_dir = state.runtimes_dir().join(format!("java-{major}"));
    if let Some(existing) = find_java_bin_in_dir(&target_dir, java_binary_name()) {
        if probe_java_version(&existing).is_some() {
            return Ok(existing);
        }
    }

    if let Some(em) = emitter {
        em.emit("Java", &format!("Consultando Adoptium JRE {major}..."), 0, 2);
    }

    let url = format!(
        "https://api.adoptium.net/v3/assets/latest/{major}/hotspot?architecture={}&image_type=jre&os={}&vendor=eclipse",
        adoptium_arch(),
        adoptium_os()
    );

    let assets: Vec<AdoptiumAssetResponse> = state
        .http
        .get(&url)
        .send()
        .await?
        .error_for_status()?
        .json()
        .await?;

    let pkg = assets
        .into_iter()
        .map(|a| a.binary.package)
        .find(|p| p.name.ends_with(".zip"))
        .ok_or_else(|| {
            LaikaError::Java(format!(
                "No se encontró paquete ZIP de Adoptium JRE {major} para este sistema"
            ))
        })?;

    if let Some(em) = emitter {
        em.emit("Java", &format!("Descargando {}", pkg.name), 1, 2);
    }

    let bytes = state
        .http
        .get(&pkg.link)
        .send()
        .await?
        .error_for_status()?
        .bytes()
        .await?;

    if let Some(expected_sha256) = &pkg.checksum {
        let mut hasher = Sha256::new();
        hasher.update(&bytes);
        let actual = hex::encode(hasher.finalize());
        if !actual.eq_ignore_ascii_case(expected_sha256) {
            return Err(LaikaError::HashMismatch {
                file: pkg.name,
                expected: expected_sha256.clone(),
                actual,
            });
        }
    }

    tokio::fs::create_dir_all(&target_dir).await?;
    let zip_path = target_dir.join("runtime.zip");
    tokio::fs::write(&zip_path, &bytes).await?;

    let target_clone = target_dir.clone();
    let zip_clone = zip_path.clone();
    tokio::task::spawn_blocking(move || extract_zip(&zip_clone, &target_clone))
        .await
        .map_err(|e| LaikaError::Java(e.to_string()))??;

    let _ = tokio::fs::remove_file(&zip_path).await;

    if let Some(em) = emitter {
        em.emit("Java", &format!("JRE {major} listo"), 2, 2);
    }

    find_java_bin_in_dir(&target_dir, java_binary_name()).ok_or_else(|| {
        LaikaError::Java(format!(
            "No se encontró el binario de Java tras extraer JRE {major}"
        ))
    })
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
