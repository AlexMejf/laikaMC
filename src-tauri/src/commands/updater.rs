use super::updater_version::{
    extract_version_label, is_installer_asset, is_newer_version, spawn_installer,
    spawn_self_replace,
};
use crate::error::{LaikaError, LaikaResult};
use crate::mojang::downloader::ProgressEmitter;
use crate::state::AppState;
use futures::StreamExt;
use serde::{Deserialize, Serialize};
use tauri::{AppHandle, State};
use tokio::io::AsyncWriteExt;

const GITHUB_RELEASES_URL: &str =
    "https://api.github.com/repos/AlexMejf/laikaMC/releases?per_page=10";
const HORIZON_SHA256SUMS_URL: &str = "https://dl.playhorizon.dev/nightly/SHA256SUMS";
const MCLOGS_API_URL: &str = "https://api.mclo.gs/1/log";

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct LauncherUpdateInfo {
    pub current_version: String,
    pub latest_version: String,
    pub release_name: String,
    pub has_update: bool,
    pub release_url: String,
    pub notes: String,
    pub asset_url: Option<String>,
    pub asset_name: Option<String>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct HorizonUpdateInfo {
    pub installed: bool,
    pub update_available: bool,
    pub message: String,
}

#[derive(Debug, Deserialize)]
struct GithubAsset {
    name: String,
    browser_download_url: String,
}

#[derive(Debug, Deserialize)]
struct GithubRelease {
    tag_name: String,
    #[serde(default)]
    name: Option<String>,
    html_url: String,
    #[serde(default)]
    draft: bool,
    #[serde(default)]
    prerelease: bool,
    #[serde(default)]
    body: Option<String>,
    #[serde(default)]
    assets: Vec<GithubAsset>,
}

#[derive(Debug, Deserialize)]
struct MclogsResponse {
    success: bool,
    url: Option<String>,
    error: Option<String>,
}

#[tauri::command]
pub async fn check_launcher_update(
    state: State<'_, AppState>,
) -> LaikaResult<LauncherUpdateInfo> {
    let current = env!("CARGO_PKG_VERSION").to_string();
    let resp = state
        .http
        .get(GITHUB_RELEASES_URL)
        .header("Accept", "application/vnd.github+json")
        .send()
        .await?;

    if resp.status().as_u16() == 404 {
        return Ok(LauncherUpdateInfo {
            current_version: current.clone(),
            latest_version: current,
            release_name: String::new(),
            has_update: false,
            release_url: "https://github.com/AlexMejf/laikaMC/releases".to_string(),
            notes: "No published GitHub releases yet.".to_string(),
            asset_url: None,
            asset_name: None,
        });
    }

    let releases: Vec<GithubRelease> = resp.error_for_status()?.json().await?;
    let published: Vec<&GithubRelease> = releases.iter().filter(|r| !r.draft).collect();
    let Some(release) = published
        .iter()
        .copied()
        .find(|r| !r.prerelease)
        .or_else(|| published.first().copied())
    else {
        return Ok(LauncherUpdateInfo {
            current_version: current.clone(),
            latest_version: current,
            release_name: String::new(),
            has_update: false,
            release_url: "https://github.com/AlexMejf/laikaMC/releases".to_string(),
            notes: "No published GitHub releases yet.".to_string(),
            asset_url: None,
            asset_name: None,
        });
    };

    let release_name = release
        .name
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .unwrap_or(&release.tag_name)
        .to_string();
    let latest = extract_version_label(&release.tag_name, &release_name);
    let has_update = is_newer_version(&current, &latest);

    let chosen_asset = release
        .assets
        .iter()
        .find(|a| {
            let lower = a.name.to_ascii_lowercase();
            lower.ends_with("-setup.exe") || lower.ends_with(".exe")
        })
        .or_else(|| {
            release
                .assets
                .iter()
                .find(|a| a.name.to_ascii_lowercase().ends_with(".msi"))
        });

    Ok(LauncherUpdateInfo {
        current_version: current,
        latest_version: latest,
        release_name,
        has_update,
        release_url: release.html_url.clone(),
        notes: release.body.clone().unwrap_or_default(),
        asset_url: chosen_asset.map(|a| a.browser_download_url.clone()),
        asset_name: chosen_asset.map(|a| a.name.clone()),
    })
}

#[tauri::command]
pub async fn install_launcher_update(
    app: AppHandle,
    state: State<'_, AppState>,
    asset_url: String,
) -> LaikaResult<()> {
    let clean_url = asset_url.trim();
    if !clean_url.starts_with("https://github.com/")
        && !clean_url.starts_with("https://objects.githubusercontent.com/")
        && !clean_url.starts_with("https://release-assets.githubusercontent.com/")
    {
        return Err(LaikaError::Validation(
            "Update URL must be an official GitHub release asset".to_string(),
        ));
    }

    let is_installer = is_installer_asset(clean_url);
    let current_exe = std::env::current_exe()
        .map_err(|e| LaikaError::Other(format!("Could not locate current executable: {e}")))?;

    let staging_path = if is_installer {
        let filename = clean_url
            .rsplit('/')
            .next()
            .and_then(|s| s.split('?').next())
            .filter(|s| !s.is_empty())
            .unwrap_or("LaikaMC-update-setup.exe");
        std::env::temp_dir().join(filename)
    } else {
        let parent_dir = current_exe
            .parent()
            .ok_or_else(|| LaikaError::Other("Invalid executable directory".to_string()))?;
        parent_dir.join("laikamc.exe.new")
    };

    let emitter = ProgressEmitter::new(app.clone());
    emitter.emit("Updating LaikaMC", "Downloading latest release...", 0, 100);

    let resp = state
        .http
        .get(clean_url)
        .send()
        .await?
        .error_for_status()?;
    let total = resp.content_length().unwrap_or(0);
    let mut stream = resp.bytes_stream();
    let mut file = tokio::fs::File::create(&staging_path).await?;
    let mut downloaded: u64 = 0;
    let mut header = [0u8; 2];
    let mut header_filled = 0usize;

    while let Some(chunk_res) = stream.next().await {
        let chunk = chunk_res?;
        if header_filled < 2 {
            let take = (2 - header_filled).min(chunk.len());
            header[header_filled..header_filled + take].copy_from_slice(&chunk[..take]);
            header_filled += take;
        }
        file.write_all(&chunk).await?;
        downloaded = downloaded.saturating_add(chunk.len() as u64);
        if total > 0 {
            let pct = ((downloaded * 100) / total).min(100) as usize;
            emitter.emit("Updating LaikaMC", "Downloading latest release...", pct, 100);
        }
    }
    file.flush().await?;
    drop(file);

    let is_msi = staging_path
        .extension()
        .and_then(|e| e.to_str())
        .map(|e| e.eq_ignore_ascii_case("msi"))
        .unwrap_or(false);

    if downloaded < 1_000_000 || (!is_msi && &header != b"MZ") {
        let _ = tokio::fs::remove_file(&staging_path).await;
        return Err(LaikaError::Validation(
            "Downloaded update file is not a valid Windows executable".to_string(),
        ));
    }

    if is_installer {
        emitter.emit("Updating LaikaMC", "Applying update & restarting...", 100, 100);
        spawn_installer(&staging_path, &current_exe)?;
    } else {
        emitter.emit("Updating LaikaMC", "Applying update & restarting...", 100, 100);
        spawn_self_replace(&current_exe, &staging_path)?;
    }
    app.exit(0);
    Ok(())
}

#[tauri::command]
pub async fn check_horizon_update(
    state: State<'_, AppState>,
) -> LaikaResult<HorizonUpdateInfo> {
    let horizon_dir = state.runtimes_dir().join("horizon");
    let installed = horizon_dir.is_dir();
    let local_sums_path = horizon_dir.join("SHA256SUMS.cached");

    let remote_sums = state
        .http
        .get(HORIZON_SHA256SUMS_URL)
        .send()
        .await?
        .error_for_status()?
        .text()
        .await?;

    if !installed {
        return Ok(HorizonUpdateInfo {
            installed: false,
            update_available: false,
            message: "Horizon is not installed yet; latest nightly will download on launch."
                .to_string(),
        });
    }

    let local_sums = tokio::fs::read_to_string(&local_sums_path)
        .await
        .unwrap_or_default();

    if local_sums.trim() == remote_sums.trim() {
        Ok(HorizonUpdateInfo {
            installed: true,
            update_available: false,
            message: "Horizon nightly is up to date.".to_string(),
        })
    } else {
        Ok(HorizonUpdateInfo {
            installed: true,
            update_available: true,
            message: "A newer Horizon nightly build is available.".to_string(),
        })
    }
}

#[tauri::command]
pub async fn reset_horizon_runtime(state: State<'_, AppState>) -> LaikaResult<()> {
    let horizon_dir = state.runtimes_dir().join("horizon");
    if horizon_dir.is_dir() {
        for bin in [
            "horizon-client.exe",
            "horizon-prepare.exe",
            "horizon-client",
            "horizon-prepare",
            "SHA256SUMS.cached",
        ] {
            let _ = tokio::fs::remove_file(horizon_dir.join(bin)).await;
        }
    }
    if let Ok(resp) = state.http.get(HORIZON_SHA256SUMS_URL).send().await {
        if let Ok(text) = resp.text().await {
            let _ = tokio::fs::create_dir_all(&horizon_dir).await;
            let _ = tokio::fs::write(horizon_dir.join("SHA256SUMS.cached"), text).await;
        }
    }
    Ok(())
}

#[tauri::command]
pub async fn upload_crash_log(
    state: State<'_, AppState>,
    content: String,
) -> LaikaResult<String> {
    let trimmed = content.trim();
    if trimmed.is_empty() {
        return Err(LaikaError::Validation("Console log is empty".to_string()));
    }

    let resp: MclogsResponse = state
        .http
        .post(MCLOGS_API_URL)
        .form(&[("content", trimmed)])
        .send()
        .await?
        .error_for_status()?
        .json()
        .await?;

    if resp.success {
        resp.url
            .ok_or_else(|| LaikaError::Other("mclo.gs did not return a URL".to_string()))
    } else {
        Err(LaikaError::Other(
            resp.error
                .unwrap_or_else(|| "Failed to upload log to mclo.gs".to_string()),
        ))
    }
}
