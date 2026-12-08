use crate::error::{LaikaError, LaikaResult};
use crate::mojang::downloader::ProgressEmitter;
use crate::state::AppState;
use futures::StreamExt;
use serde::{Deserialize, Serialize};
use tauri::{AppHandle, State};
use tokio::io::AsyncWriteExt;

const GITHUB_LATEST_RELEASE_URL: &str =
    "https://api.github.com/repos/AlexMejf/laikaMC/releases/latest";
const HORIZON_SHA256SUMS_URL: &str = "https://dl.playhorizon.dev/nightly/SHA256SUMS";
const MCLOGS_API_URL: &str = "https://api.mclo.gs/1/log";

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct LauncherUpdateInfo {
    pub current_version: String,
    pub latest_version: String,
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
    html_url: String,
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
        .get(GITHUB_LATEST_RELEASE_URL)
        .header("Accept", "application/vnd.github+json")
        .send()
        .await?;

    if resp.status().as_u16() == 404 {
        return Ok(LauncherUpdateInfo {
            current_version: current.clone(),
            latest_version: current,
            has_update: false,
            release_url: "https://github.com/AlexMejf/laikaMC/releases".to_string(),
            notes: "No published GitHub releases yet.".to_string(),
            asset_url: None,
            asset_name: None,
        });
    }

    let release: GithubRelease = resp.error_for_status()?.json().await?;
    let latest = release
        .tag_name
        .trim()
        .trim_start_matches('v')
        .to_string();
    let has_update = is_newer_version(&current, &latest);

    let chosen_asset = release
        .assets
        .iter()
        .find(|a| a.name.eq_ignore_ascii_case("laikamc.exe"))
        .or_else(|| {
            release
                .assets
                .iter()
                .find(|a| a.name.to_ascii_lowercase().ends_with(".exe"))
        });

    Ok(LauncherUpdateInfo {
        current_version: current,
        latest_version: latest,
        has_update,
        release_url: release.html_url,
        notes: release.body.unwrap_or_default(),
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

    let current_exe = std::env::current_exe()
        .map_err(|e| LaikaError::Other(format!("Could not locate current executable: {e}")))?;
    let parent_dir = current_exe
        .parent()
        .ok_or_else(|| LaikaError::Other("Invalid executable directory".to_string()))?;
    let staging_path = parent_dir.join("laikamc.exe.new");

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

    if downloaded < 1_000_000 || &header != b"MZ" {
        let _ = tokio::fs::remove_file(&staging_path).await;
        return Err(LaikaError::Validation(
            "Downloaded update file is not a valid Windows executable".to_string(),
        ));
    }

    emitter.emit("Updating LaikaMC", "Applying update & restarting...", 100, 100);
    spawn_self_replace(&current_exe, &staging_path)?;
    app.exit(0);
    Ok(())
}

#[cfg(target_os = "windows")]
fn spawn_self_replace(current_exe: &std::path::Path, staging_exe: &std::path::Path) -> LaikaResult<()> {
    use std::os::windows::process::CommandExt;
    use std::process::Command;

    let pid = std::process::id();
    let cur = current_exe.to_string_lossy().replace('\'', "''");
    let stg = staging_exe.to_string_lossy().replace('\'', "''");

    let script = format!(
        "for ($i=0; $i -lt 60; $i++) {{ if (-not (Get-Process -Id {pid} -ErrorAction SilentlyContinue)) {{ break }}; Start-Sleep -Milliseconds 250 }}; \
         for ($j=0; $j -lt 20; $j++) {{ try {{ Move-Item -LiteralPath '{stg}' -Destination '{cur}' -Force; break }} catch {{ Start-Sleep -Milliseconds 300 }} }}; \
         Start-Process -FilePath '{cur}'"
    );

    Command::new("powershell")
        .args(["-NoProfile", "-WindowStyle", "Hidden", "-Command", &script])
        .creation_flags(0x08000000)
        .spawn()
        .map_err(|e| LaikaError::Other(format!("Could not launch updater helper: {e}")))?;

    Ok(())
}

#[cfg(not(target_os = "windows"))]
fn spawn_self_replace(_current_exe: &std::path::Path, _staging_exe: &std::path::Path) -> LaikaResult<()> {
    Err(LaikaError::Other("Auto-replace is only supported on Windows".to_string()))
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

fn is_newer_version(current: &str, latest: &str) -> bool {
    let parse = |s: &str| -> Vec<u32> {
        s.split(|c: char| !c.is_ascii_digit())
            .filter(|p| !p.is_empty())
            .filter_map(|p| p.parse::<u32>().ok())
            .collect()
    };
    let cur = parse(current);
    let lat = parse(latest);
    let len = cur.len().max(lat.len());
    for i in 0..len {
        let a = *cur.get(i).unwrap_or(&0);
        let b = *lat.get(i).unwrap_or(&0);
        if b != a {
            return b > a;
        }
    }
    false
}
