pub mod fabric;
pub mod forge;
pub mod horizon;
pub mod horizon_mods;
pub mod neoforge;

use std::path::PathBuf;

#[derive(Debug, Clone)]
pub struct ResolvedLoader {
    pub main_class: String,
    pub libraries: Vec<PathBuf>,
    pub extra_jvm_args: Vec<String>,
    pub extra_game_args: Vec<String>,
}
