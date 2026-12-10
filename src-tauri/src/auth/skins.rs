use crate::auth::microsoft::ensure_valid_ms_profile;
use crate::error::{LaikaError, LaikaResult};
use crate::state::{AppState, LoaderType};
use base64::engine::general_purpose::STANDARD;
use base64::Engine;
use serde::{Deserialize, Serialize};
use std::io::Write;
use std::path::Path;
use std::time::{SystemTime, UNIX_EPOCH};
use zip::write::SimpleFileOptions;
use zip::ZipWriter;

const MINESKIN_V2_SKINS_URL: &str = "https://api.mineskin.org/v2/skins";
const TEXTURES_BASE_URL: &str = "https://textures.minecraft.net/texture";
const MC_SKINS_UPLOAD_URL: &str = "https://api.minecraftservices.com/minecraft/profile/skins";
const MAX_SKIN_BYTES: usize = 2 * 1024 * 1024;
const PNG_SIGNATURE: [u8; 8] = [0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A];

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SkinCatalogItem {
    pub uuid: String,
    pub name: String,
    pub texture_hash: String,
    pub head_url: String,
    pub body_url: String,
}

#[derive(Debug, Deserialize)]
struct MineSkinListResponse {
    #[serde(default)]
    skins: Vec<MineSkinEntry>,
}

#[derive(Debug, Deserialize)]
struct MineSkinEntry {
    uuid: String,
    name: Option<String>,
    texture: String,
}

pub async fn search_skin_catalog(
    state: &AppState,
    query: &str,
    size: u32,
) -> LaikaResult<Vec<SkinCatalogItem>> {
    let clamped = size.clamp(1, 32);
    let trimmed = query.trim();
    let url = if trimmed.is_empty() {
        format!("{MINESKIN_V2_SKINS_URL}?size={clamped}")
    } else {
        format!(
            "{MINESKIN_V2_SKINS_URL}?size={clamped}&filter={}",
            urlencoding::encode(trimmed)
        )
    };

    let resp: MineSkinListResponse = state
        .http
        .get(&url)
        .send()
        .await?
        .error_for_status()?
        .json()
        .await?;

    let items = resp
        .skins
        .into_iter()
        .filter(|s| is_valid_texture_hash(&s.texture))
        .map(|s| {
            let label = s
                .name
                .filter(|n| !n.trim().is_empty())
                .unwrap_or_else(|| format!("Skin {}", &s.uuid[..6.min(s.uuid.len())]));
            SkinCatalogItem {
                uuid: s.uuid,
                name: label,
                head_url: format!("https://mc-heads.net/avatar/{}/64", s.texture),
                body_url: format!("https://mc-heads.net/body/{}/100", s.texture),
                texture_hash: s.texture,
            }
        })
        .collect();

    Ok(items)
}

pub async fn apply_catalog_skin(state: &AppState, texture_hash: &str) -> LaikaResult<()> {
    if !is_valid_texture_hash(texture_hash) {
        return Err(LaikaError::Validation(
            "Invalid skin texture hash".to_string(),
        ));
    }

    let url = format!("{TEXTURES_BASE_URL}/{texture_hash}");
    let bytes = state
        .http
        .get(&url)
        .send()
        .await?
        .error_for_status()?
        .bytes()
        .await?;

    let skin_path = state.base_dir.join("skin.png");
    tokio::fs::write(&skin_path, &bytes).await?;

    let mut settings = state.settings.read().await.clone();
    if !settings.offline_mode {
        if let Some(ms_session) = settings.microsoft_session.clone() {
            let auth = ensure_valid_ms_profile(state, &ms_session).await?;
            upload_skin_to_mc_services(state, &auth.access_token, &bytes, "classic").await?;
        }
    }

    settings.selected_skin_hash = Some(texture_hash.to_string());
    let username = settings.offline_username.clone();
    state.save_settings(settings).await?;
    sync_skin_to_all_instances(state, &username).await;

    Ok(())
}

pub async fn upload_custom_skin(
    state: &AppState,
    data_base64: &str,
    variant: &str,
) -> LaikaResult<()> {
    let clean_b64 = data_base64
        .split_once(',')
        .map(|(_, rest)| rest)
        .unwrap_or(data_base64)
        .trim();
    let bytes = STANDARD
        .decode(clean_b64)
        .map_err(|_| LaikaError::Validation("Invalid base64 image data".to_string()))?;

    validate_skin_png(&bytes)?;

    let normalized_variant = if variant.eq_ignore_ascii_case("slim") {
        "slim"
    } else {
        "classic"
    };

    let mut settings = state.settings.read().await.clone();
    if !settings.offline_mode {
        if let Some(ms_session) = settings.microsoft_session.clone() {
            let auth = ensure_valid_ms_profile(state, &ms_session).await?;
            upload_skin_to_mc_services(state, &auth.access_token, &bytes, normalized_variant)
                .await?;
        }
    }

    let skin_path = state.base_dir.join("skin.png");
    tokio::fs::write(&skin_path, &bytes).await?;

    let stamp = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_millis())
        .unwrap_or(0);
    settings.selected_skin_hash = Some(format!("custom:{stamp}"));
    let username = settings.offline_username.clone();
    state.save_settings(settings).await?;

    sync_skin_to_all_instances(state, &username).await;
    Ok(())
}

pub async fn read_custom_skin_base64(state: &AppState) -> LaikaResult<Option<String>> {
    let skin_path = state.base_dir.join("skin.png");
    if !skin_path.is_file() {
        return Ok(None);
    }
    let bytes = tokio::fs::read(&skin_path).await?;
    Ok(Some(STANDARD.encode(bytes)))
}

fn validate_skin_png(bytes: &[u8]) -> LaikaResult<()> {
    if bytes.len() < 24 || bytes.len() > MAX_SKIN_BYTES {
        return Err(LaikaError::Validation(
            "Skin PNG must be between 24 bytes and 2 MB".to_string(),
        ));
    }
    if bytes.get(0..8) != Some(&PNG_SIGNATURE) {
        return Err(LaikaError::Validation(
            "File is not a valid PNG image".to_string(),
        ));
    }
    let width = u32::from_be_bytes([bytes[16], bytes[17], bytes[18], bytes[19]]);
    let height = u32::from_be_bytes([bytes[20], bytes[21], bytes[22], bytes[23]]);
    let valid_dims = width >= 64
        && width <= 1024
        && (height == width || height.saturating_mul(2) == width);
    if !valid_dims {
        return Err(LaikaError::Validation(format!(
            "Invalid skin dimensions ({width}x{height}). Expected 64x64 or 64x32 PNG."
        )));
    }
    Ok(())
}

async fn upload_skin_to_mc_services(
    state: &AppState,
    access_token: &str,
    png_bytes: &[u8],
    variant: &str,
) -> LaikaResult<()> {
    const BOUNDARY: &str = "----LaikaMCSkinBoundary7MA4YWxkTrZu0gW";
    let mut body = Vec::with_capacity(png_bytes.len() + 256);
    body.extend_from_slice(
        format!(
            "--{BOUNDARY}\r\nContent-Disposition: form-data; name=\"variant\"\r\n\r\n{variant}\r\n--{BOUNDARY}\r\nContent-Disposition: form-data; name=\"file\"; filename=\"skin.png\"\r\nContent-Type: image/png\r\n\r\n"
        )
        .as_bytes(),
    );
    body.extend_from_slice(png_bytes);
    body.extend_from_slice(format!("\r\n--{BOUNDARY}--\r\n").as_bytes());

    let resp = state
        .http
        .post(MC_SKINS_UPLOAD_URL)
        .bearer_auth(access_token)
        .header(
            reqwest::header::CONTENT_TYPE,
            format!("multipart/form-data; boundary={BOUNDARY}"),
        )
        .body(body)
        .send()
        .await?;

    if !resp.status().is_success() {
        let status = resp.status();
        let text = resp.text().await.unwrap_or_default();
        return Err(LaikaError::Other(format!(
            "Minecraft Services rejected skin upload ({status}): {text}"
        )));
    }
    Ok(())
}

async fn sync_skin_to_all_instances(state: &AppState, username: &str) {
    if let Ok(instances) = state.list_instances().await {
        for inst in instances {
            if let Ok(dir) = state.instance_dir(&inst.id) {
                match inst.loader_type {
                    LoaderType::Horizon | LoaderType::Vanilla => {
                        let _ = sync_skin_resourcepack(state, &dir).await;
                    }
                    LoaderType::Fabric | LoaderType::NeoForge | LoaderType::Forge => {
                        let _ = sync_skin_to_instance(state, &dir, username).await;
                    }
                }
            }
        }
    }
}

pub async fn sync_skin_resourcepack(state: &AppState, instance_dir: &Path) -> LaikaResult<()> {
    let source = state.base_dir.join("skin.png");
    if !source.is_file() {
        return Ok(());
    }

    let skin_bytes = tokio::fs::read(&source).await?;
    let packs_dir = instance_dir.join("resourcepacks");
    tokio::fs::create_dir_all(&packs_dir).await?;
    let pack_path = packs_dir.join("LaikaMC_Skin.zip");

    let pack_path_clone = pack_path.clone();
    tokio::task::spawn_blocking(move || write_skin_pack_zip(&pack_path_clone, &skin_bytes))
        .await
        .map_err(|e| LaikaError::Other(e.to_string()))??;

    enable_pack_in_options(instance_dir, "file/LaikaMC_Skin.zip").await?;
    Ok(())
}

fn write_skin_pack_zip(dest: &Path, skin_bytes: &[u8]) -> LaikaResult<()> {
    let file = std::fs::File::create(dest)?;
    let mut zip = ZipWriter::new(file);
    let opts = SimpleFileOptions::default().compression_method(zip::CompressionMethod::Deflated);

    let mcmeta = r#"{"pack":{"pack_format":97,"min_format":[15,0],"max_format":[999,0],"supported_formats":[15,999],"description":"LaikaMC Skin"}}"#;
    zip.start_file("pack.mcmeta", opts)?;
    zip.write_all(mcmeta.as_bytes())?;

    const NAMES: [&str; 9] = [
        "steve", "alex", "ari", "efe", "kai", "makena", "noor", "sunny", "zuri",
    ];
    for variant in ["wide", "slim"] {
        for name in NAMES {
            let entry = format!("assets/minecraft/textures/entity/player/{variant}/{name}.png");
            zip.start_file(entry, opts)?;
            zip.write_all(skin_bytes)?;
        }
    }

    zip.finish()?;
    Ok(())
}

async fn enable_pack_in_options(instance_dir: &Path, pack_entry: &str) -> LaikaResult<()> {
    let options_path = instance_dir.join("options.txt");
    let token = format!("\"{pack_entry}\"");

    if !options_path.is_file() {
        let content = format!("resourcePacks:[\"vanilla\",{token}]\n");
        tokio::fs::write(&options_path, content).await?;
        return Ok(());
    }

    let raw = tokio::fs::read_to_string(&options_path).await?;
    let mut found = false;
    let mut updated_lines: Vec<String> = Vec::new();

    for line in raw.lines() {
        if let Some(rest) = line.strip_prefix("resourcePacks:") {
            found = true;
            if rest.contains(&token) {
                updated_lines.push(line.to_string());
            } else if let Some(inner) = rest.trim().strip_prefix('[').and_then(|s| s.strip_suffix(']')) {
                let inner_trimmed = inner.trim();
                let next = if inner_trimmed.is_empty() {
                    format!("resourcePacks:[\"vanilla\",{token}]")
                } else {
                    format!("resourcePacks:[{inner_trimmed},{token}]")
                };
                updated_lines.push(next);
            } else {
                updated_lines.push(format!("resourcePacks:[\"vanilla\",{token}]"));
            }
        } else {
            updated_lines.push(line.to_string());
        }
    }

    if !found {
        updated_lines.push(format!("resourcePacks:[\"vanilla\",{token}]"));
    }

    tokio::fs::write(&options_path, format!("{}\n", updated_lines.join("\n"))).await?;
    Ok(())
}

pub async fn sync_skin_to_instance(
    state: &AppState,
    instance_dir: &Path,
    username: &str,
) -> LaikaResult<()> {
    let source = state.base_dir.join("skin.png");
    if !source.is_file() {
        return Ok(());
    }

    let csl_dir = instance_dir.join("CustomSkinLoader");
    let local_skins_dir = csl_dir.join("LocalSkin").join("skins");
    tokio::fs::create_dir_all(&local_skins_dir).await?;

    let target_skin = local_skins_dir.join(format!("{username}.png"));
    tokio::fs::copy(&source, &target_skin).await?;

    let config_path = csl_dir.join("CustomSkinLoader.json");
    if !config_path.is_file() {
        let default_cfg = serde_json::json!({
            "enableDynamicSkull": true,
            "enableTransparentSkin": true,
            "loadlist": [
                { "name": "LocalSkin", "type": "Legacy", "checkPNG": false, "skin": "LocalSkin/skins/{USERNAME}.png", "model": "auto", "cape": "LocalSkin/capes/{USERNAME}.png", "elytra": "LocalSkin/elytras/{USERNAME}.png" },
                { "name": "Mojang", "type": "MojangAPI" }
            ]
        });
        let raw = serde_json::to_string_pretty(&default_cfg)?;
        tokio::fs::write(&config_path, raw).await?;
    }

    Ok(())
}

fn is_valid_texture_hash(hash: &str) -> bool {
    !hash.is_empty()
        && hash.len() <= 128
        && hash.chars().all(|c| c.is_ascii_hexdigit())
}
