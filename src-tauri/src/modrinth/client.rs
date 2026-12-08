use crate::error::{LaikaError, LaikaResult};
use crate::modrinth::models::{ModrinthProject, ModrinthSearchResponse, ModrinthVersion};
use crate::state::AppState;

const MODRINTH_API_BASE: &str = "https://api.modrinth.com/v2";

pub async fn search_projects(
    state: &AppState,
    query: &str,
    project_type: &str,
    mc_version: Option<&str>,
    loader: Option<&str>,
    limit: u32,
    offset: u32,
) -> LaikaResult<ModrinthSearchResponse> {
    let mut facets: Vec<Vec<String>> = vec![vec![format!("project_type:{project_type}")]];

    if let Some(mc) = mc_version.filter(|s| !s.trim().is_empty()) {
        facets.push(vec![format!("versions:{mc}")]);
    }

    if project_type == "mod" {
        if let Some(ld) = loader.filter(|s| !s.trim().is_empty() && *s != "vanilla") {
            facets.push(vec![format!("categories:{ld}")]);
        }
    }

    let facets_json = serde_json::to_string(&facets)?;
    let url = format!(
        "{MODRINTH_API_BASE}/search?query={}&facets={}&limit={}&offset={}",
        urlencoding::encode(query),
        urlencoding::encode(&facets_json),
        limit.min(50),
        offset
    );

    let resp = state.http.get(&url).send().await?.error_for_status()?;
    Ok(resp.json::<ModrinthSearchResponse>().await?)
}

pub async fn get_project(state: &AppState, project_id: &str) -> LaikaResult<ModrinthProject> {
    let url = format!("{MODRINTH_API_BASE}/project/{}", urlencoding::encode(project_id));
    let resp = state.http.get(&url).send().await?.error_for_status()?;
    Ok(resp.json::<ModrinthProject>().await?)
}

pub async fn get_version_by_id(state: &AppState, version_id: &str) -> LaikaResult<ModrinthVersion> {
    let url = format!("{MODRINTH_API_BASE}/version/{}", urlencoding::encode(version_id));
    let resp = state.http.get(&url).send().await?.error_for_status()?;
    Ok(resp.json::<ModrinthVersion>().await?)
}

pub async fn get_project_versions(
    state: &AppState,
    project_id: &str,
    mc_version: Option<&str>,
    loader: Option<&str>,
) -> LaikaResult<Vec<ModrinthVersion>> {
    let mut params: Vec<String> = Vec::new();
    if let Some(mc) = mc_version.filter(|s| !s.trim().is_empty()) {
        let encoded = serde_json::to_string(&vec![mc])?;
        params.push(format!("game_versions={}", urlencoding::encode(&encoded)));
    }
    if let Some(ld) = loader.filter(|s| !s.trim().is_empty() && *s != "vanilla") {
        let encoded = serde_json::to_string(&vec![ld])?;
        params.push(format!("loaders={}", urlencoding::encode(&encoded)));
    }

    let query_str = if params.is_empty() {
        String::new()
    } else {
        format!("?{}", params.join("&"))
    };

    let url = format!(
        "{MODRINTH_API_BASE}/project/{}/version{query_str}",
        urlencoding::encode(project_id)
    );
    let resp = state.http.get(&url).send().await?.error_for_status()?;
    let versions = resp.json::<Vec<ModrinthVersion>>().await?;
    if versions.is_empty() {
        return Err(LaikaError::Modrinth(format!(
            "No hay versiones compatibles para el proyecto {project_id}"
        )));
    }
    Ok(versions)
}
