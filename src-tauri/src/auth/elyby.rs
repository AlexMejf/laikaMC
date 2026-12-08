use crate::auth::AuthProfile;
use crate::error::{LaikaError, LaikaResult};
use crate::mojang::downloader::ProgressEmitter;
use crate::state::AppState;
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use std::path::PathBuf;
use uuid::Uuid;

pub const ELYBY_AUTH_URL: &str = "https://authserver.ely.by/auth/authenticate";
pub const ELYBY_INJECTOR_API: &str = "https://authserver.ely.by/api/authlib-injector";
const AUTHLIB_INJECTOR_LATEST_URL: &str =
    "https://authlib-injector.yushi.moe/artifact/latest.json";

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ElyBySession {
    pub username: String,
    pub uuid: String,
    pub access_token: String,
    pub client_token: String,
}

#[derive(Debug, Serialize)]
struct ElyByAuthRequest<'a> {
    username: &'a str,
    password: &'a str,
    #[serde(rename = "clientToken")]
    client_token: &'a str,
    #[serde(rename = "requestUser")]
    request_user: bool,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct ElyByAuthResponse {
    access_token: String,
    client_token: String,
    selected_profile: Option<ElyByProfile>,
}

#[derive(Debug, Deserialize)]
struct ElyByProfile {
    id: String,
    name: String,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct ElyByErrorResponse {
    error_message: Option<String>,
}

#[derive(Debug, Deserialize)]
struct InjectorArtifact {
    download_url: String,
    checksums: InjectorChecksums,
}

#[derive(Debug, Deserialize)]
struct InjectorChecksums {
    sha256: String,
}

pub async fn login_elyby(
    state: &AppState,
    username_or_email: &str,
    password: &str,
) -> LaikaResult<ElyBySession> {
    let clean_user = username_or_email.trim();
    if clean_user.is_empty() || password.is_empty() {
        return Err(LaikaError::Validation(
            "Ingresa tu usuario/correo y contraseña de Ely.by".to_string(),
        ));
    }

    let client_token = Uuid::new_v4().simple().to_string();
    let body = ElyByAuthRequest {
        username: clean_user,
        password,
        client_token: &client_token,
        request_user: false,
    };

    let resp = state.http.post(ELYBY_AUTH_URL).json(&body).send().await?;
    if !resp.status().is_success() {
        let msg = resp
            .json::<ElyByErrorResponse>()
            .await
            .ok()
            .and_then(|e| e.error_message)
            .unwrap_or_else(|| "Credenciales de Ely.by inválidas".to_string());
        return Err(LaikaError::Validation(msg));
    }

    let parsed: ElyByAuthResponse = resp.json().await?;
    let profile = parsed.selected_profile.ok_or_else(|| {
        LaikaError::Other("La cuenta de Ely.by no tiene un perfil activo".to_string())
    })?;

    Ok(ElyBySession {
        username: profile.name,
        uuid: profile.id,
        access_token: parsed.access_token,
        client_token: parsed.client_token,
    })
}

pub fn session_to_auth_profile(session: &ElyBySession) -> AuthProfile {
    AuthProfile {
        username: session.username.clone(),
        uuid: session.uuid.clone(),
        access_token: session.access_token.clone(),
        user_type: "mojang".to_string(),
        is_offline: false,
    }
}

pub async fn ensure_authlib_injector(
    state: &AppState,
    emitter: Option<&ProgressEmitter>,
) -> LaikaResult<PathBuf> {
    let dest = state.runtimes_dir().join("authlib-injector.jar");
    if dest.is_file() {
        return Ok(dest);
    }

    if let Some(em) = emitter {
        em.emit("Skins", "Downloading authlib-injector...", 0, 1);
    }

    let meta: InjectorArtifact = state
        .http
        .get(AUTHLIB_INJECTOR_LATEST_URL)
        .send()
        .await?
        .error_for_status()?
        .json()
        .await?;

    let bytes = state
        .http
        .get(&meta.download_url)
        .send()
        .await?
        .error_for_status()?
        .bytes()
        .await?;

    let mut hasher = Sha256::new();
    hasher.update(&bytes);
    let actual = hex::encode(hasher.finalize());
    if !actual.eq_ignore_ascii_case(&meta.checksums.sha256) {
        return Err(LaikaError::HashMismatch {
            file: "authlib-injector.jar".to_string(),
            expected: meta.checksums.sha256,
            actual,
        });
    }

    tokio::fs::write(&dest, &bytes).await?;
    if let Some(em) = emitter {
        em.emit("Skins", "authlib-injector ready", 1, 1);
    }
    Ok(dest)
}
