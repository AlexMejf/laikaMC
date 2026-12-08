use crate::error::{LaikaError, LaikaResult};
use crate::loaders::ResolvedLoader;
use crate::mojang::downloader::ProgressEmitter;
use crate::mojang::libraries::resolve_and_download_libraries;
use crate::mojang::manifest::Library;
use crate::state::AppState;
use serde::{Deserialize, Serialize};
use std::path::Path;

const FABRIC_META_BASE: &str = "https://meta.fabricmc.net/v2/versions/loader";

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct FabricLoaderEntry {
    pub loader: FabricLoaderInfo,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct FabricLoaderInfo {
    pub version: String,
    pub stable: bool,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct FabricProfileJson {
    main_class: String,
    libraries: Vec<FabricLibrary>,
    arguments: Option<FabricArguments>,
}

#[derive(Debug, Deserialize)]
struct FabricLibrary {
    name: String,
    url: Option<String>,
}

#[derive(Debug, Deserialize)]
struct FabricArguments {
    jvm: Option<Vec<String>>,
    game: Option<Vec<String>>,
}

pub async fn fetch_fabric_versions(
    state: &AppState,
    mc_version: &str,
) -> LaikaResult<Vec<FabricLoaderInfo>> {
    let url = format!("{FABRIC_META_BASE}/{mc_version}");
    let entries: Vec<FabricLoaderEntry> = state
        .http
        .get(&url)
        .send()
        .await?
        .error_for_status()?
        .json()
        .await?;

    Ok(entries.into_iter().map(|e| e.loader).collect())
}

pub async fn resolve_fabric_loader(
    state: &AppState,
    mc_version: &str,
    loader_version: Option<&str>,
    natives_dir: &Path,
    emitter: Option<&ProgressEmitter>,
) -> LaikaResult<ResolvedLoader> {
    let version = match loader_version.filter(|v| !v.trim().is_empty()) {
        Some(v) => v.to_string(),
        None => {
            let list = fetch_fabric_versions(state, mc_version).await?;
            list.iter()
                .find(|l| l.stable)
                .or_else(|| list.first())
                .map(|l| l.version.clone())
                .ok_or_else(|| {
                    LaikaError::VersionNotFound(format!(
                        "No hay versiones de Fabric para Minecraft {mc_version}"
                    ))
                })?
        }
    };

    let url = format!("{FABRIC_META_BASE}/{mc_version}/{version}/profile/json");
    let profile: FabricProfileJson = state
        .http
        .get(&url)
        .send()
        .await?
        .error_for_status()?
        .json()
        .await?;

    let libs: Vec<Library> = profile
        .libraries
        .into_iter()
        .map(|l| Library {
            name: l.name,
            downloads: None,
            url: Some(l.url.unwrap_or_else(|| "https://maven.fabricmc.net/".to_string())),
            rules: None,
            natives: None,
            extract: None,
        })
        .collect();

    let downloaded = resolve_and_download_libraries(state, &libs, natives_dir, emitter).await?;

    let extra_jvm_args = profile
        .arguments
        .as_ref()
        .and_then(|a| a.jvm.clone())
        .unwrap_or_default();
    let extra_game_args = profile
        .arguments
        .as_ref()
        .and_then(|a| a.game.clone())
        .unwrap_or_default();

    Ok(ResolvedLoader {
        main_class: profile.main_class,
        libraries: downloaded,
        extra_jvm_args,
        extra_game_args,
    })
}
