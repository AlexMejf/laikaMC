use crate::config_code::schema::{
    ConfigCodePayload, CONFIG_CODE_PREFIX, CONFIG_CODE_VERSION, MAX_DECOMPRESSED_BYTES,
    MAX_MODS_PER_CODE,
};
use crate::error::{LaikaError, LaikaResult};
use crate::loaders::horizon_mods::install_horizon_mod;
use crate::modrinth::installer::install_modrinth_project;
use crate::mojang::downloader::ProgressEmitter;
use crate::state::{AppState, InstanceConfig, LoaderType};
use base64::engine::general_purpose::URL_SAFE_NO_PAD;
use base64::Engine;
use flate2::read::DeflateDecoder;
use std::io::Read;
use std::path::Path;
use uuid::Uuid;

pub fn decode_config_code(raw: &str) -> LaikaResult<ConfigCodePayload> {
    let trimmed = raw.trim();
    let encoded = trimmed.strip_prefix(CONFIG_CODE_PREFIX).ok_or_else(|| {
        LaikaError::ConfigCode("El código debe comenzar con 'CFG1_'".to_string())
    })?;

    if encoded.is_empty() || encoded.len() > 128 * 1024 {
        return Err(LaikaError::ConfigCode(
            "Longitud de código inválida".to_string(),
        ));
    }

    let compressed = URL_SAFE_NO_PAD
        .decode(encoded)
        .map_err(|e| LaikaError::ConfigCode(format!("Base64URL inválido: {e}")))?;

    let decoder = DeflateDecoder::new(compressed.as_slice());
    let mut limited = decoder.take((MAX_DECOMPRESSED_BYTES + 1) as u64);
    let mut decompressed = Vec::new();
    limited
        .read_to_end(&mut decompressed)
        .map_err(|e| LaikaError::ConfigCode(format!("Error al descomprimir: {e}")))?;

    if decompressed.len() > MAX_DECOMPRESSED_BYTES {
        return Err(LaikaError::ConfigCode(
            "El código excede el tamaño máximo permitido tras descomprimir".to_string(),
        ));
    }

    let payload: ConfigCodePayload = serde_json::from_slice(&decompressed)
        .map_err(|e| LaikaError::ConfigCode(format!("JSON inválido dentro del código: {e}")))?;

    validate_payload(&payload)?;
    Ok(payload)
}

pub fn validate_payload(payload: &ConfigCodePayload) -> LaikaResult<()> {
    if payload.v != CONFIG_CODE_VERSION {
        return Err(LaikaError::ConfigCode(format!(
            "Versión de código no soportada: {}",
            payload.v
        )));
    }

    if !is_safe_token(&payload.mc, 32) {
        return Err(LaikaError::ConfigCode(
            "Versión de Minecraft inválida en el código".to_string(),
        ));
    }

    if let Some(ver) = &payload.loader.version {
        if !is_safe_token(ver, 48) {
            return Err(LaikaError::ConfigCode(
                "Versión de loader inválida en el código".to_string(),
            ));
        }
    }

    if payload.jvm.min_ram_mb < 512
        || payload.jvm.max_ram_mb > 65536
        || payload.jvm.min_ram_mb > payload.jvm.max_ram_mb
    {
        return Err(LaikaError::ConfigCode(
            "Rangos de RAM fuera de límites seguros (512MB - 65536MB)".to_string(),
        ));
    }

    if payload.mods.len() > MAX_MODS_PER_CODE {
        return Err(LaikaError::ConfigCode(format!(
            "Demasiados mods en un solo código (máx. {MAX_MODS_PER_CODE})"
        )));
    }

    for entry in &payload.mods {
        if !is_safe_modrinth_id(&entry.p) || !is_safe_modrinth_id(&entry.ver) {
            return Err(LaikaError::ConfigCode(format!(
                "Identificador de mod inválido: {}/{}",
                entry.p, entry.ver
            )));
        }
    }

    if let Some(opts) = &payload.options {
        if let Some(fov) = opts.fov {
            if !(-1.0..=2.0).contains(&fov) {
                return Err(LaikaError::ConfigCode("FOV fuera de rango".to_string()));
            }
        }
        if let Some(rd) = opts.render_distance {
            if !(2..=64).contains(&rd) {
                return Err(LaikaError::ConfigCode(
                    "Distancia de renderizado fuera de rango (2-64)".to_string(),
                ));
            }
        }
    }

    Ok(())
}

pub async fn import_config_code(
    state: &AppState,
    raw_code: &str,
    instance_name: &str,
    emitter: Option<&ProgressEmitter>,
) -> LaikaResult<InstanceConfig> {
    let payload = decode_config_code(raw_code)?;
    let clean_name = instance_name.trim();
    if clean_name.is_empty() || clean_name.len() > 64 {
        return Err(LaikaError::Validation(
            "El nombre de la instancia debe tener entre 1 y 64 caracteres".to_string(),
        ));
    }

    let id = format!("inst-{}", &Uuid::new_v4().simple().to_string()[..10]);
    let instance = InstanceConfig {
        id: id.clone(),
        name: clean_name.to_string(),
        mc_version: payload.mc.clone(),
        loader_type: payload.loader.loader_type.clone(),
        loader_version: payload.loader.version.clone(),
        min_ram_mb: payload.jvm.min_ram_mb,
        max_ram_mb: payload.jvm.max_ram_mb,
        java_path: None,
        installed_mods: Vec::new(),
        override_ram: false,
        jvm_args: None,
        window_width: None,
        window_height: None,
        fullscreen: false,
    };

    state.save_instance(&instance).await?;

    if let Some(opts) = &payload.options {
        let dir = state.instance_dir(&id)?;
        write_safe_options(&dir, opts.fov, opts.render_distance).await?;
    }

    for entry in &payload.mods {
        if payload.loader.loader_type == LoaderType::Horizon {
            install_horizon_mod(state, &id, &entry.p, emitter).await?;
        } else {
            install_modrinth_project(state, &id, &entry.p, Some(&entry.ver), emitter).await?;
        }
    }

    state.load_instance(&id).await
}

async fn write_safe_options(
    instance_dir: &Path,
    fov: Option<f32>,
    render_distance: Option<u8>,
) -> LaikaResult<()> {
    let mut lines = Vec::new();
    if let Some(f) = fov {
        lines.push(format!("fov:{f}"));
    }
    if let Some(rd) = render_distance {
        lines.push(format!("renderDistance:{rd}"));
    }
    if !lines.is_empty() {
        let options_path = instance_dir.join("options.txt");
        tokio::fs::write(&options_path, lines.join("\n")).await?;
    }
    Ok(())
}

fn is_safe_token(s: &str, max_len: usize) -> bool {
    !s.is_empty()
        && s.len() <= max_len
        && !s.contains("..")
        && s.chars()
            .all(|c| c.is_ascii_alphanumeric() || c == '.' || c == '-' || c == '_' || c == '+')
}

fn is_safe_modrinth_id(s: &str) -> bool {
    !s.is_empty()
        && s.len() <= 32
        && s.chars()
            .all(|c| c.is_ascii_alphanumeric() || c == '-' || c == '_')
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::config_code::encoder::encode_config_code;
    use crate::config_code::schema::{ConfigJvm, ConfigLoader, ConfigModEntry, ConfigOptions};
    use crate::state::LoaderType;

    #[test]
    fn roundtrip_config_code() {
        let payload = ConfigCodePayload {
            v: 1,
            mc: "1.21.1".to_string(),
            loader: ConfigLoader {
                loader_type: LoaderType::Fabric,
                version: Some("0.16.5".to_string()),
            },
            jvm: ConfigJvm {
                min_ram_mb: 2048,
                max_ram_mb: 4096,
            },
            mods: vec![ConfigModEntry {
                p: "AANobbMI".to_string(),
                ver: "abc12345".to_string(),
            }],
            options: Some(ConfigOptions {
                fov: Some(0.25),
                render_distance: Some(12),
            }),
        };

        let code = encode_config_code(&payload).expect("encode");
        assert!(code.starts_with("CFG1_"));
        let decoded = decode_config_code(&code).expect("decode");
        assert_eq!(payload, decoded);
    }
}
