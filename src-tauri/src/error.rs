use serde::Serialize;
use thiserror::Error;

#[derive(Debug, Error)]
pub enum LaikaError {
    #[error("Network error: {0}")]
    Network(#[from] reqwest::Error),

    #[error("Disk I/O error: {0}")]
    Io(#[from] std::io::Error),

    #[error("JSON error: {0}")]
    Json(#[from] serde_json::Error),

    #[error("ZIP extraction error: {0}")]
    Zip(#[from] zip::result::ZipError),

    #[error("Hash verification failed for {file}: expected {expected}, got {actual}")]
    HashMismatch {
        file: String,
        expected: String,
        actual: String,
    },

    #[error("Version not found: {0}")]
    VersionNotFound(String),

    #[error("Instance not found: {0}")]
    InstanceNotFound(String),

    #[error("Validation failed: {0}")]
    Validation(String),

    #[error("Java error: {0}")]
    Java(String),

    #[error("Launch error: {0}")]
    Launch(String),

    #[error("Content error: {0}")]
    Modrinth(String),

    #[error("Config code error: {0}")]
    ConfigCode(String),

    #[error("P2P LAN error: {0}")]
    P2p(String),

    #[error("{0}")]
    Other(String),
}

pub type LaikaResult<T> = Result<T, LaikaError>;

impl Serialize for LaikaError {
    fn serialize<S>(&self, serializer: S) -> Result<S::Ok, S::Error>
    where
        S: serde::Serializer,
    {
        serializer.serialize_str(&self.to_string())
    }
}
