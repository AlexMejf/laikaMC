use crate::state::LoaderType;
use serde::{Deserialize, Serialize};

pub const CONFIG_CODE_PREFIX: &str = "CFG1_";
pub const CONFIG_CODE_VERSION: u8 = 1;
pub const MAX_DECOMPRESSED_BYTES: usize = 256 * 1024;
pub const MAX_MODS_PER_CODE: usize = 300;

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct ConfigCodePayload {
    pub v: u8,
    pub mc: String,
    pub loader: ConfigLoader,
    pub jvm: ConfigJvm,
    #[serde(default)]
    pub mods: Vec<ConfigModEntry>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub options: Option<ConfigOptions>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct ConfigLoader {
    #[serde(rename = "type")]
    pub loader_type: LoaderType,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub version: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct ConfigJvm {
    pub min_ram_mb: u32,
    pub max_ram_mb: u32,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct ConfigModEntry {
    pub p: String,
    pub ver: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct ConfigOptions {
    #[serde(skip_serializing_if = "Option::is_none")]
    pub fov: Option<f32>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub render_distance: Option<u8>,
}
