use crate::config_code::schema::{
    ConfigCodePayload, ConfigJvm, ConfigLoader, ConfigModEntry, ConfigOptions, CONFIG_CODE_PREFIX,
    CONFIG_CODE_VERSION,
};
use crate::error::{LaikaError, LaikaResult};
use crate::state::InstanceConfig;
use base64::engine::general_purpose::URL_SAFE_NO_PAD;
use base64::Engine;
use flate2::write::DeflateEncoder;
use flate2::Compression;
use std::io::Write;
use std::path::Path;

pub fn encode_config_code(payload: &ConfigCodePayload) -> LaikaResult<String> {
    let json_bytes = serde_json::to_vec(payload)?;
    let mut encoder = DeflateEncoder::new(Vec::new(), Compression::best());
    encoder
        .write_all(&json_bytes)
        .map_err(|e| LaikaError::ConfigCode(format!("Compression error: {e}")))?;
    let compressed = encoder
        .finish()
        .map_err(|e| LaikaError::ConfigCode(format!("Failed to finalize compression: {e}")))?;

    let encoded = URL_SAFE_NO_PAD.encode(compressed);
    Ok(format!("{CONFIG_CODE_PREFIX}{encoded}"))
}

pub async fn build_payload_from_instance(
    instance: &InstanceConfig,
    instance_dir: &Path,
) -> ConfigCodePayload {
    let mods = instance
        .installed_mods
        .iter()
        .filter(|m| m.enabled && !m.is_local)
        .map(|m| ConfigModEntry {
            p: m.project_id.clone(),
            ver: m.version_id.clone(),
        })
        .collect();

    let options = read_basic_options(&instance_dir.join("options.txt")).await;

    ConfigCodePayload {
        v: CONFIG_CODE_VERSION,
        mc: instance.mc_version.clone(),
        loader: ConfigLoader {
            loader_type: instance.loader_type.clone(),
            version: instance.loader_version.clone(),
        },
        jvm: ConfigJvm {
            min_ram_mb: instance.min_ram_mb,
            max_ram_mb: instance.max_ram_mb,
        },
        mods,
        options,
    }
}

async fn read_basic_options(path: &Path) -> Option<ConfigOptions> {
    let content = tokio::fs::read_to_string(path).await.ok()?;
    let mut fov = None;
    let mut render_distance = None;

    for line in content.lines() {
        if let Some(val) = line.strip_prefix("fov:") {
            fov = val.trim().parse::<f32>().ok();
        } else if let Some(val) = line.strip_prefix("renderDistance:") {
            render_distance = val.trim().parse::<u8>().ok();
        }
    }

    if fov.is_none() && render_distance.is_none() {
        None
    } else {
        Some(ConfigOptions {
            fov,
            render_distance,
        })
    }
}
