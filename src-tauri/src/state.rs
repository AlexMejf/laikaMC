use crate::auth::elyby::ElyBySession;
use crate::auth::microsoft::MicrosoftSession;
use crate::error::{LaikaError, LaikaResult};
use crate::loaders::horizon_mods::HorizonModEntry;
use crate::mojang::manifest::VersionManifest;
use serde::{Deserialize, Serialize};
use std::path::{Path, PathBuf};
use tokio::sync::RwLock;

pub const USER_AGENT: &str = "AexStudio/LaikaMC/0.1.0 (https://github.com/aexstudio/laikamc)";

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "lowercase")]
pub enum LoaderType {
    Vanilla,
    Fabric,
    NeoForge,
    Forge,
    Horizon,
}

impl Default for LoaderType {
    fn default() -> Self {
        Self::Vanilla
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct InstalledMod {
    pub project_id: String,
    pub version_id: String,
    pub title: String,
    pub file_name: String,
    pub project_type: String,
    pub enabled: bool,
    #[serde(default)]
    pub is_local: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct InstanceConfig {
    pub id: String,
    pub name: String,
    pub mc_version: String,
    pub loader_type: LoaderType,
    pub loader_version: Option<String>,
    pub min_ram_mb: u32,
    pub max_ram_mb: u32,
    pub java_path: Option<String>,
    pub installed_mods: Vec<InstalledMod>,
    #[serde(default)]
    pub override_ram: bool,
    #[serde(default)]
    pub jvm_args: Option<String>,
    #[serde(default)]
    pub window_width: Option<u32>,
    #[serde(default)]
    pub window_height: Option<u32>,
    #[serde(default)]
    pub fullscreen: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct QuickPlayServer {
    pub id: String,
    pub name: String,
    pub address: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LauncherSettings {
    pub offline_mode: bool,
    pub offline_username: String,
    pub default_min_ram_mb: u32,
    pub default_max_ram_mb: u32,
    pub java_path_override: Option<String>,
    pub active_instance_id: Option<String>,
    #[serde(default = "default_true")]
    pub hide_on_launch: bool,
    #[serde(default)]
    pub custom_ram_enabled: bool,
    #[serde(default = "default_true")]
    pub offline_skins_enabled: bool,
    #[serde(default)]
    pub selected_skin_hash: Option<String>,
    #[serde(default)]
    pub elyby_session: Option<ElyBySession>,
    #[serde(default)]
    pub microsoft_session: Option<MicrosoftSession>,
    #[serde(default)]
    pub microsoft_client_id: Option<String>,
    #[serde(default = "default_language")]
    pub language: String,
    #[serde(default)]
    pub data_dir_override: Option<String>,
    #[serde(default = "default_true")]
    pub discord_rpc_enabled: bool,
    #[serde(default)]
    pub quick_play_servers: Vec<QuickPlayServer>,
    #[serde(default)]
    pub p2p_custom_relay_url: Option<String>,
}

fn default_true() -> bool {
    true
}

fn default_language() -> String {
    "en".to_string()
}

impl Default for LauncherSettings {
    fn default() -> Self {
        Self {
            offline_mode: false,
            offline_username: "Player".to_string(),
            default_min_ram_mb: 1024,
            default_max_ram_mb: 4096,
            java_path_override: None,
            active_instance_id: None,
            hide_on_launch: true,
            custom_ram_enabled: false,
            offline_skins_enabled: true,
            selected_skin_hash: None,
            elyby_session: None,
            microsoft_session: None,
            microsoft_client_id: None,
            language: default_language(),
            data_dir_override: None,
            discord_rpc_enabled: true,
            quick_play_servers: Vec::new(),
            p2p_custom_relay_url: None,
        }
    }
}

pub struct AppState {
    pub base_dir: PathBuf,
    pub active_data_dir: std::sync::RwLock<PathBuf>,
    pub http: reqwest::Client,
    pub manifest_cache: RwLock<Option<VersionManifest>>,
    pub horizon_mods_cache: RwLock<Option<Vec<HorizonModEntry>>>,
    pub settings: RwLock<LauncherSettings>,
    pub p2p: std::sync::Arc<crate::p2p::P2pManager>,
}

impl AppState {
    pub fn initialize() -> LaikaResult<Self> {
        let base_dir = dirs::data_dir()
            .unwrap_or_else(|| PathBuf::from("."))
            .join("LaikaMC");

        std::fs::create_dir_all(&base_dir)?;

        let http = reqwest::Client::builder()
            .user_agent(USER_AGENT)
            .build()?;

        let settings = load_settings_sync(&base_dir).unwrap_or_default();
        let resolved_data_dir = resolve_data_dir(&base_dir, settings.data_dir_override.as_deref());
        ensure_data_subdirs(&resolved_data_dir)?;

        Ok(Self {
            base_dir,
            active_data_dir: std::sync::RwLock::new(resolved_data_dir),
            http,
            manifest_cache: RwLock::new(None),
            horizon_mods_cache: RwLock::new(None),
            settings: RwLock::new(settings),
            p2p: std::sync::Arc::new(crate::p2p::P2pManager::new()),
        })
    }

    pub fn data_dir(&self) -> PathBuf {
        self.active_data_dir
            .read()
            .map(|g| g.clone())
            .unwrap_or_else(|_| self.base_dir.clone())
    }

    pub fn assets_dir(&self) -> PathBuf {
        self.data_dir().join("assets")
    }

    pub fn libraries_dir(&self) -> PathBuf {
        self.data_dir().join("libraries")
    }

    pub fn versions_dir(&self) -> PathBuf {
        self.data_dir().join("versions")
    }

    pub fn runtimes_dir(&self) -> PathBuf {
        self.data_dir().join("runtimes")
    }

    pub fn instances_dir(&self) -> PathBuf {
        self.data_dir().join("instances")
    }

    pub fn instance_dir(&self, id: &str) -> LaikaResult<PathBuf> {
        validate_safe_id(id)?;
        Ok(self.instances_dir().join(id))
    }

    pub async fn save_settings(&self, mut updated: LauncherSettings) -> LaikaResult<()> {
        let clean_override = updated
            .data_dir_override
            .as_deref()
            .map(str::trim)
            .filter(|s| !s.is_empty())
            .map(str::to_string);

        if let Some(ref raw) = clean_override {
            let p = PathBuf::from(raw);
            if !p.is_absolute() {
                return Err(LaikaError::Validation(
                    "Installation directory must be an absolute path".to_string(),
                ));
            }
            ensure_data_subdirs(&p)?;
        }

        updated.data_dir_override = clean_override;
        updated.p2p_custom_relay_url = updated
            .p2p_custom_relay_url
            .as_deref()
            .map(str::trim)
            .filter(|s| !s.is_empty())
            .map(str::to_string);

        if let Some(ref relay_raw) = updated.p2p_custom_relay_url {
            crate::p2p::validate_relay_url(relay_raw)?;
        }

        let next_data_dir = resolve_data_dir(&self.base_dir, updated.data_dir_override.as_deref());
        ensure_data_subdirs(&next_data_dir)?;

        let path = self.base_dir.join("settings.json");
        let content = serde_json::to_string_pretty(&updated)?;
        tokio::fs::write(&path, content).await?;
        if let Ok(mut dir_guard) = self.active_data_dir.write() {
            *dir_guard = next_data_dir;
        }
        let mut guard = self.settings.write().await;
        *guard = updated;
        Ok(())
    }

    pub async fn list_instances(&self) -> LaikaResult<Vec<InstanceConfig>> {
        let dir = self.instances_dir();
        let mut entries = tokio::fs::read_dir(&dir).await?;
        let mut instances = Vec::new();
        while let Some(entry) = entries.next_entry().await? {
            let meta_path = entry.path().join("instance.json");
            if meta_path.is_file() {
                if let Ok(raw) = tokio::fs::read_to_string(&meta_path).await {
                    if let Ok(cfg) = serde_json::from_str::<InstanceConfig>(&raw) {
                        instances.push(cfg);
                    }
                }
            }
        }
        instances.sort_by(|a, b| a.name.to_lowercase().cmp(&b.name.to_lowercase()));
        Ok(instances)
    }

    pub async fn load_instance(&self, id: &str) -> LaikaResult<InstanceConfig> {
        let path = self.instance_dir(id)?.join("instance.json");
        if !path.is_file() {
            return Err(LaikaError::InstanceNotFound(id.to_string()));
        }
        let raw = tokio::fs::read_to_string(&path).await?;
        Ok(serde_json::from_str(&raw)?)
    }

    pub async fn save_instance(&self, cfg: &InstanceConfig) -> LaikaResult<()> {
        let dir = self.instance_dir(&cfg.id)?;
        tokio::fs::create_dir_all(&dir).await?;
        tokio::fs::create_dir_all(dir.join("mods")).await?;
        tokio::fs::create_dir_all(dir.join("plugins")).await?;
        let content = serde_json::to_string_pretty(cfg)?;
        tokio::fs::write(dir.join("instance.json"), content).await?;
        Ok(())
    }
}

fn load_settings_sync(base_dir: &Path) -> Option<LauncherSettings> {
    let raw = std::fs::read_to_string(base_dir.join("settings.json")).ok()?;
    serde_json::from_str(&raw).ok()
}

fn resolve_data_dir(base_dir: &Path, override_path: Option<&str>) -> PathBuf {
    match override_path.map(str::trim).filter(|s| !s.is_empty()) {
        Some(raw) => {
            let p = PathBuf::from(raw);
            if p.is_absolute() {
                p
            } else {
                base_dir.to_path_buf()
            }
        }
        None => base_dir.to_path_buf(),
    }
}

fn ensure_data_subdirs(dir: &Path) -> LaikaResult<()> {
    for sub in ["assets", "libraries", "versions", "runtimes", "instances"] {
        std::fs::create_dir_all(dir.join(sub))?;
    }
    Ok(())
}

pub fn validate_safe_id(id: &str) -> LaikaResult<()> {
    if id.is_empty() || id.len() > 64 {
        return Err(LaikaError::Validation(
            "El identificador debe tener entre 1 y 64 caracteres".to_string(),
        ));
    }
    if !id
        .chars()
        .all(|c| c.is_ascii_alphanumeric() || c == '-' || c == '_')
    {
        return Err(LaikaError::Validation(
            "El identificador contiene caracteres no permitidos".to_string(),
        ));
    }
    Ok(())
}
