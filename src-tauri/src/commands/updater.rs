use crate::error::{LaikaError, LaikaResult};
use crate::state::AppState;
use serde::{Deserialize, Serialize};
use tauri::State;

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
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct HorizonUpdateInfo {
    pub installed: bool,
    pub update_available: bool,
    pub message: String,
}

#[derive(Debug, Deserialize)]
struct GithubRelease {
    tag_name: String,
    html_url: String,
    #[serde(default)]
    body: Option<String>,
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
        });
    }

    let release: GithubRelease = resp.error_for_status()?.json().await?;
    let latest = release
        .tag_name
        .trim()
        .trim_start_matches('v')
        .to_string();
    let has_update = is_newer_version(&current, &latest);

    Ok(LauncherUpdateInfo {
        current_version: current,
        latest_version: latest,
        has_update,
        release_url: release.html_url,
        notes: release.body.unwrap_or_default(),
    })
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
