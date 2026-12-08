use crate::error::{LaikaError, LaikaResult};
use crate::mojang::downloader::{verify_file_sha1, DownloadTask, ProgressEmitter};
use crate::state::AppState;
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::path::PathBuf;

pub const VERSION_MANIFEST_URL: &str =
    "https://piston-meta.mojang.com/mc/game/version_manifest_v2.json";

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct VersionManifest {
    pub latest: LatestVersions,
    pub versions: Vec<VersionSummary>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct LatestVersions {
    pub release: String,
    pub snapshot: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct VersionSummary {
    pub id: String,
    #[serde(rename = "type")]
    pub version_type: String,
    pub url: String,
    pub time: String,
    pub release_time: String,
    pub sha1: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct VersionDetails {
    pub id: String,
    #[serde(rename = "type")]
    pub version_type: String,
    pub main_class: String,
    pub asset_index: AssetIndexRef,
    pub assets: String,
    pub downloads: VersionDownloads,
    pub java_version: Option<JavaVersionSpec>,
    pub libraries: Vec<Library>,
    pub arguments: Option<VersionArguments>,
    pub minecraft_arguments: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct JavaVersionSpec {
    pub component: String,
    pub major_version: u32,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AssetIndexRef {
    pub id: String,
    pub sha1: String,
    pub size: u64,
    pub total_size: Option<u64>,
    pub url: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct VersionDownloads {
    pub client: DownloadArtifact,
    pub server: Option<DownloadArtifact>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DownloadArtifact {
    pub path: Option<String>,
    pub sha1: String,
    pub size: u64,
    pub url: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Library {
    pub name: String,
    pub downloads: Option<LibraryDownloads>,
    pub url: Option<String>,
    pub rules: Option<Vec<Rule>>,
    pub natives: Option<HashMap<String, String>>,
    pub extract: Option<ExtractRules>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct LibraryDownloads {
    pub artifact: Option<DownloadArtifact>,
    pub classifiers: Option<HashMap<String, DownloadArtifact>>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Rule {
    pub action: String,
    pub os: Option<OsRule>,
    pub features: Option<HashMap<String, bool>>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct OsRule {
    pub name: Option<String>,
    pub arch: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ExtractRules {
    pub exclude: Option<Vec<String>>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct VersionArguments {
    pub game: Option<Vec<serde_json::Value>>,
    pub jvm: Option<Vec<serde_json::Value>>,
}

pub async fn fetch_manifest(state: &AppState, force_refresh: bool) -> LaikaResult<VersionManifest> {
    if !force_refresh {
        let guard = state.manifest_cache.read().await;
        if let Some(cached) = guard.as_ref() {
            return Ok(cached.clone());
        }
    }

    let manifest = state
        .http
        .get(VERSION_MANIFEST_URL)
        .send()
        .await?
        .error_for_status()?
        .json::<VersionManifest>()
        .await?;

    let mut guard = state.manifest_cache.write().await;
    *guard = Some(manifest.clone());
    Ok(manifest)
}

pub async fn fetch_version_details(
    state: &AppState,
    version_id: &str,
) -> LaikaResult<VersionDetails> {
    let version_dir = state.versions_dir().join(version_id);
    let json_path = version_dir.join(format!("{version_id}.json"));

    let manifest = fetch_manifest(state, false).await?;
    let summary = manifest
        .versions
        .iter()
        .find(|v| v.id == version_id)
        .ok_or_else(|| LaikaError::VersionNotFound(version_id.to_string()))?;

    if json_path.is_file() && verify_file_sha1(&json_path, &summary.sha1).await.unwrap_or(false) {
        let raw = tokio::fs::read_to_string(&json_path).await?;
        return Ok(serde_json::from_str(&raw)?);
    }

    tokio::fs::create_dir_all(&version_dir).await?;
    let bytes = state
        .http
        .get(&summary.url)
        .send()
        .await?
        .error_for_status()?
        .bytes()
        .await?;

    tokio::fs::write(&json_path, &bytes).await?;
    if !verify_file_sha1(&json_path, &summary.sha1).await? {
        return Err(LaikaError::HashMismatch {
            file: format!("{version_id}.json"),
            expected: summary.sha1.clone(),
            actual: "invalid".to_string(),
        });
    }

    Ok(serde_json::from_slice(&bytes)?)
}

pub async fn ensure_client_jar(
    state: &AppState,
    details: &VersionDetails,
    emitter: Option<&ProgressEmitter>,
) -> LaikaResult<PathBuf> {
    let jar_path = state
        .versions_dir()
        .join(&details.id)
        .join(format!("{}.jar", details.id));

    let task = DownloadTask {
        url: details.downloads.client.url.clone(),
        dest: jar_path.clone(),
        sha1: Some(details.downloads.client.sha1.clone()),
        sha512: None,
        label: format!("{}.jar", details.id),
    };

    crate::mojang::downloader::download_batch(&state.http, vec![task], "Cliente", emitter).await?;
    Ok(jar_path)
}

pub async fn ensure_server_jar(
    state: &AppState,
    details: &VersionDetails,
    emitter: Option<&ProgressEmitter>,
) -> LaikaResult<PathBuf> {
    let server = details.downloads.server.as_ref().ok_or_else(|| {
        LaikaError::VersionNotFound(format!(
            "La versión {} no incluye server.jar en el manifiesto",
            details.id
        ))
    })?;

    let jar_path = state.versions_dir().join(&details.id).join("server.jar");
    let task = DownloadTask {
        url: server.url.clone(),
        dest: jar_path.clone(),
        sha1: Some(server.sha1.clone()),
        sha512: None,
        label: format!("{}/server.jar", details.id),
    };

    crate::mojang::downloader::download_batch(&state.http, vec![task], "Servidor base", emitter)
        .await?;
    Ok(jar_path)
}
