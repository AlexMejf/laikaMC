use serde::Serialize;
use thiserror::Error;

#[derive(Debug, Error)]
pub enum LaikaError {
    #[error("Error de red: {0}")]
    Network(#[from] reqwest::Error),

    #[error("Error de E/S en disco: {0}")]
    Io(#[from] std::io::Error),

    #[error("Error de serialización JSON: {0}")]
    Json(#[from] serde_json::Error),

    #[error("Error al descomprimir archivo ZIP: {0}")]
    Zip(#[from] zip::result::ZipError),

    #[error("Verificación de hash fallida para {file}: esperado {expected}, obtenido {actual}")]
    HashMismatch {
        file: String,
        expected: String,
        actual: String,
    },

    #[error("Versión no encontrada: {0}")]
    VersionNotFound(String),

    #[error("Instancia no encontrada: {0}")]
    InstanceNotFound(String),

    #[error("Validación fallida: {0}")]
    Validation(String),

    #[error("Error de Java: {0}")]
    Java(String),

    #[error("Error de lanzamiento: {0}")]
    Launch(String),

    #[error("Error de contenido: {0}")]
    Modrinth(String),

    #[error("Error de código de configuración: {0}")]
    ConfigCode(String),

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
