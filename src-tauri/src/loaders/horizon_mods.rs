use crate::error::{LaikaError, LaikaResult};
use crate::modrinth::installer::target_folder_for_type;
use crate::modrinth::models::{ModrinthSearchHit, ModrinthSearchResponse};
use crate::mojang::downloader::ProgressEmitter;
use crate::state::{AppState, InstalledMod};
use serde::Deserialize;
use sha2::{Digest, Sha256};

const HORIZON_MODS_INDEX_URL: &str = "https://dl.playhorizon.dev/mods/index.json";
const HORIZON_MODS_FILES_BASE: &str = "https://dl.playhorizon.dev/mods/files";
const HORIZON_MODS_ICONS_BASE: &str = "https://dl.playhorizon.dev/mods/pages/icons";

#[derive(Debug, Deserialize)]
struct HorizonModsIndex {
    mods: Vec<HorizonModEntry>,
}

#[derive(Debug, Clone, Deserialize)]
pub struct HorizonModEntry {
    pub id: String,
    pub name: String,
    pub kind: String,
    #[serde(default)]
    pub summary: String,
    #[serde(default)]
    pub authors: Vec<String>,
    #[serde(default)]
    pub categories: Vec<String>,
    #[serde(default)]
    pub tags: Vec<String>,
    pub version: String,
    #[serde(default)]
    pub game: String,
    pub file: String,
    pub sha256: Option<String>,
}

pub async fn fetch_horizon_catalog(state: &AppState) -> LaikaResult<Vec<HorizonModEntry>> {
    {
        let guard = state.horizon_mods_cache.read().await;
        if let Some(cached) = guard.as_ref() {
            return Ok(cached.clone());
        }
    }

    let index: HorizonModsIndex = state
        .http
        .get(HORIZON_MODS_INDEX_URL)
        .send()
        .await?
        .error_for_status()?
        .json()
        .await?;

    let mut guard = state.horizon_mods_cache.write().await;
    *guard = Some(index.mods.clone());
    Ok(index.mods)
}

fn normalized_type(kind: &str) -> &'static str {
    match kind {
        "shader" | "shaderpack" => "shader",
        "resourcepack" => "resourcepack",
        "datapack" => "datapack",
        _ => "mod",
    }
}

pub async fn search_horizon_mods(
    state: &AppState,
    query: &str,
    project_type: &str,
    limit: u32,
    offset: u32,
) -> LaikaResult<ModrinthSearchResponse> {
    let catalog = fetch_horizon_catalog(state).await?;
    let q = query.trim().to_lowercase();

    let filtered: Vec<&HorizonModEntry> = catalog
        .iter()
        .filter(|m| normalized_type(&m.kind) == project_type)
        .filter(|m| {
            if q.is_empty() {
                return true;
            }
            m.name.to_lowercase().contains(&q)
                || m.id.to_lowercase().contains(&q)
                || m.summary.to_lowercase().contains(&q)
                || m.tags.iter().any(|t| t.to_lowercase().contains(&q))
                || m.authors.iter().any(|a| a.to_lowercase().contains(&q))
        })
        .collect();

    let total_hits = filtered.len() as u32;
    let start = (offset as usize).min(filtered.len());
    let end = (start + limit.min(50) as usize).min(filtered.len());

    let hits = filtered[start..end]
        .iter()
        .map(|m| ModrinthSearchHit {
            project_id: m.id.clone(),
            project_type: normalized_type(&m.kind).to_string(),
            slug: m.id.clone(),
            title: m.name.clone(),
            description: m.summary.clone(),
            icon_url: Some(format!("{HORIZON_MODS_ICONS_BASE}/{}.png", m.id)),
            author: m
                .authors
                .first()
                .cloned()
                .unwrap_or_else(|| "Comunidad".to_string()),
            downloads: 0,
            categories: m.categories.clone(),
            versions: vec![m.game.clone()],
        })
        .collect();

    Ok(ModrinthSearchResponse {
        hits,
        offset,
        limit,
        total_hits,
    })
}

pub async fn install_horizon_mod(
    state: &AppState,
    instance_id: &str,
    mod_id: &str,
    emitter: Option<&ProgressEmitter>,
) -> LaikaResult<Vec<InstalledMod>> {
    let catalog = fetch_horizon_catalog(state).await?;
    let entry = catalog
        .iter()
        .find(|m| m.id == mod_id)
        .ok_or_else(|| LaikaError::Modrinth(format!("Mod no encontrado: {mod_id}")))?;

    if entry.file.contains('/') || entry.file.contains('\\') || entry.file.contains("..") {
        return Err(LaikaError::Validation(format!(
            "Nombre de archivo inseguro: {}",
            entry.file
        )));
    }

    let mut instance = state.load_instance(instance_id).await?;
    let instance_dir = state.instance_dir(instance_id)?;
    let norm_type = normalized_type(&entry.kind);
    let folder = instance_dir.join(target_folder_for_type(norm_type));
    tokio::fs::create_dir_all(&folder).await?;

    if let Some(em) = emitter {
        em.emit("Content", &format!("Downloading {}", entry.name), 0, 1);
    }

    let url = format!("{HORIZON_MODS_FILES_BASE}/{}", entry.file);
    let bytes = state
        .http
        .get(&url)
        .send()
        .await?
        .error_for_status()?
        .bytes()
        .await?;

    if let Some(expected_sha256) = &entry.sha256 {
        let mut hasher = Sha256::new();
        hasher.update(&bytes);
        let actual = hex::encode(hasher.finalize());
        if !actual.eq_ignore_ascii_case(expected_sha256) {
            return Err(LaikaError::HashMismatch {
                file: entry.file.clone(),
                expected: expected_sha256.clone(),
                actual,
            });
        }
    }

    let dest = folder.join(&entry.file);
    tokio::fs::write(&dest, &bytes).await?;

    let record = InstalledMod {
        project_id: entry.id.clone(),
        version_id: entry.version.clone(),
        title: entry.name.clone(),
        file_name: entry.file.clone(),
        project_type: norm_type.to_string(),
        enabled: true,
        is_local: false,
    };

    instance
        .installed_mods
        .retain(|m| m.project_id != record.project_id);
    instance.installed_mods.push(record.clone());
    state.save_instance(&instance).await?;

    if let Some(em) = emitter {
        em.emit("Content", "Installation complete", 1, 1);
    }

    Ok(vec![record])
}
