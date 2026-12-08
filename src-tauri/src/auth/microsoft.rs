use crate::auth::AuthProfile;
use crate::error::{LaikaError, LaikaResult};
use crate::state::AppState;
use base64::engine::general_purpose::URL_SAFE_NO_PAD;
use base64::Engine;
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use std::time::{Duration, SystemTime, UNIX_EPOCH};
use tauri::AppHandle;
use tokio::io::{AsyncReadExt, AsyncWriteExt};
use tokio::net::TcpListener;
use uuid::Uuid;

const MSA_AUTHORIZE_URL: &str =
    "https://login.microsoftonline.com/consumers/oauth2/v2.0/authorize";
const MSA_TOKEN_URL: &str = "https://login.microsoftonline.com/consumers/oauth2/v2.0/token";
const XBL_AUTH_URL: &str = "https://user.auth.xboxlive.com/user/authenticate";
const XSTS_AUTH_URL: &str = "https://xsts.auth.xboxlive.com/xsts/authorize";
const MC_LOGIN_XBOX_URL: &str = "https://api.minecraftservices.com/authentication/login_with_xbox";
const MC_PROFILE_URL: &str = "https://api.minecraftservices.com/minecraft/profile";
const MSA_SCOPE: &str = "XboxLive.signin offline_access";
pub const DEFAULT_MSA_CLIENT_ID: &str = "c2447497-5542-40ed-946b-b197e449b27a";

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MicrosoftSession {
    pub client_id: String,
    pub username: String,
    pub uuid: String,
    pub access_token: String,
    pub refresh_token: String,
    pub expires_at: u64,
}

#[derive(Debug, Deserialize)]
struct TokenApiResponse {
    access_token: Option<String>,
    refresh_token: Option<String>,
    error: Option<String>,
    error_description: Option<String>,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "PascalCase")]
struct XboxAuthResponse {
    token: String,
    display_claims: XboxDisplayClaims,
}

#[derive(Debug, Deserialize)]
struct XboxDisplayClaims {
    xui: Vec<XboxXui>,
}

#[derive(Debug, Deserialize)]
struct XboxXui {
    uhs: String,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "PascalCase")]
struct XstsErrorResponse {
    #[serde(rename = "XErr")]
    x_err: Option<u64>,
}

#[derive(Debug, Deserialize)]
struct McLoginResponse {
    access_token: String,
    expires_in: u64,
}

#[derive(Debug, Deserialize)]
struct McProfileResponse {
    id: String,
    name: String,
}

fn now_unix_secs() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_secs())
        .unwrap_or(0)
}

pub async fn login_microsoft_browser(
    app: &AppHandle,
    state: &AppState,
    client_id: Option<&str>,
) -> LaikaResult<MicrosoftSession> {
    let clean_id = client_id
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .unwrap_or(DEFAULT_MSA_CLIENT_ID);

    let listener = TcpListener::bind("127.0.0.1:0").await?;
    let port = listener.local_addr()?.port();
    let redirect_uri = format!("http://localhost:{port}");

    let verifier = format!(
        "{}{}",
        Uuid::new_v4().simple(),
        Uuid::new_v4().simple()
    );
    let mut sha = Sha256::new();
    sha.update(verifier.as_bytes());
    let challenge = URL_SAFE_NO_PAD.encode(sha.finalize());
    let csrf_state = Uuid::new_v4().simple().to_string();

    let auth_url = format!(
        "{MSA_AUTHORIZE_URL}?client_id={}&response_type=code&redirect_uri={}&scope={}&code_challenge={}&code_challenge_method=S256&state={}&prompt=select_account",
        urlencoding::encode(clean_id),
        urlencoding::encode(&redirect_uri),
        urlencoding::encode(MSA_SCOPE),
        urlencoding::encode(&challenge),
        urlencoding::encode(&csrf_state),
    );

    open_system_browser(&auth_url)?;

    let code = wait_for_oauth_callback(listener, &csrf_state).await?;
    crate::show_main_window(app);

    let resp = state
        .http
        .post(MSA_TOKEN_URL)
        .form(&[
            ("grant_type", "authorization_code"),
            ("client_id", clean_id),
            ("code", code.as_str()),
            ("redirect_uri", redirect_uri.as_str()),
            ("code_verifier", verifier.as_str()),
            ("scope", MSA_SCOPE),
        ])
        .send()
        .await?;

    let parsed: TokenApiResponse = resp.json().await?;
    let (Some(ms_token), Some(refresh)) = (parsed.access_token, parsed.refresh_token) else {
        let msg = parsed
            .error_description
            .or(parsed.error)
            .unwrap_or_else(|| "Microsoft no devolvió el token de acceso".to_string());
        return Err(LaikaError::Other(msg));
    };

    exchange_ms_token_for_mc(state, clean_id, &ms_token, &refresh).await
}

async fn wait_for_oauth_callback(
    listener: TcpListener,
    expected_state: &str,
) -> LaikaResult<String> {
    let accept_result = tokio::time::timeout(Duration::from_secs(180), listener.accept())
        .await
        .map_err(|_| {
            LaikaError::Other("Tiempo de espera agotado esperando la respuesta del navegador.".to_string())
        })?;

    let (mut stream, _) = accept_result?;
    let mut buf = vec![0u8; 8192];
    let n = stream.read(&mut buf).await?;
    let request = String::from_utf8_lossy(&buf[..n]);
    let request_line = request.lines().next().unwrap_or("");
    let path_and_query = request_line.split_whitespace().nth(1).unwrap_or("");

    let query = path_and_query.split_once('?').map(|(_, q)| q).unwrap_or("");
    let mut code = None;
    let mut state_param = None;
    let mut error_param = None;

    for pair in query.split('&') {
        if let Some((k, v)) = pair.split_once('=') {
            let decoded = urlencoding::decode(v).unwrap_or_default().to_string();
            match k {
                "code" => code = Some(decoded),
                "state" => state_param = Some(decoded),
                "error_description" | "error" => {
                    if error_param.is_none() {
                        error_param = Some(decoded);
                    }
                }
                _ => {}
            }
        }
    }

    let success_html = "<!doctype html><html><head><meta charset='utf-8'><title>LaikaMC</title><style>body{margin:0;height:100vh;display:flex;align-items:center;justify-content:center;background:#09090b;color:#f4f4f5;font-family:system-ui,sans-serif}.card{padding:32px 40px;border-radius:16px;border:1px solid rgba(255,255,255,.12);background:#18181b;text-align:center}h1{margin:0 0 8px;color:#34d399;font-size:20px}p{margin:0;color:#a1a1aa;font-size:14px}</style></head><body><div class='card'><h1>¡Listo! Volviendo a LaikaMC</h1><p>Puedes cerrar esta pestaña del navegador.</p></div></body></html>";
    let http_resp = format!(
        "HTTP/1.1 200 OK\r\nContent-Type: text/html; charset=utf-8\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{}",
        success_html.len(),
        success_html
    );
    let _ = stream.write_all(http_resp.as_bytes()).await;
    let _ = stream.flush().await;

    if let Some(err) = error_param {
        return Err(LaikaError::Other(format!("Inicio de sesión cancelado: {err}")));
    }

    if state_param.as_deref() != Some(expected_state) {
        return Err(LaikaError::Other(
            "Error de verificación de seguridad (state inválido).".to_string(),
        ));
    }

    code.ok_or_else(|| {
        LaikaError::Other("No se recibió el código de autorización de Microsoft.".to_string())
    })
}

fn open_system_browser(url: &str) -> LaikaResult<()> {
    #[cfg(target_os = "windows")]
    {
        use std::os::windows::process::CommandExt;
        std::process::Command::new("rundll32")
            .args(["url.dll,FileProtocolHandler", url])
            .creation_flags(0x08000000)
            .spawn()
            .map_err(|e| LaikaError::Other(format!("No se pudo abrir el navegador: {e}")))?;
        return Ok(());
    }

    #[cfg(target_os = "macos")]
    {
        std::process::Command::new("open")
            .arg(url)
            .spawn()
            .map_err(|e| LaikaError::Other(format!("No se pudo abrir el navegador: {e}")))?;
        return Ok(());
    }

    #[cfg(all(not(target_os = "windows"), not(target_os = "macos")))]
    {
        std::process::Command::new("xdg-open")
            .arg(url)
            .spawn()
            .map_err(|e| LaikaError::Other(format!("No se pudo abrir el navegador: {e}")))?;
        Ok(())
    }
}

pub async fn ensure_valid_ms_profile(
    state: &AppState,
    session: &MicrosoftSession,
) -> LaikaResult<AuthProfile> {
    if session.expires_at > now_unix_secs() + 300 {
        return Ok(session_to_auth_profile(session));
    }

    let resp = state
        .http
        .post(MSA_TOKEN_URL)
        .form(&[
            ("grant_type", "refresh_token"),
            ("client_id", session.client_id.as_str()),
            ("refresh_token", session.refresh_token.as_str()),
            ("scope", MSA_SCOPE),
        ])
        .send()
        .await?;

    let parsed: TokenApiResponse = resp.json().await?;
    let ms_token = parsed.access_token.ok_or_else(|| {
        LaikaError::Other(
            "La sesión de Microsoft expiró. Vuelve a iniciar sesión en tu perfil.".to_string(),
        )
    })?;
    let next_refresh = parsed
        .refresh_token
        .unwrap_or_else(|| session.refresh_token.clone());

    let refreshed =
        exchange_ms_token_for_mc(state, &session.client_id, &ms_token, &next_refresh).await?;

    let mut settings = state.settings.read().await.clone();
    settings.microsoft_session = Some(refreshed.clone());
    let _ = state.save_settings(settings).await;

    Ok(session_to_auth_profile(&refreshed))
}

pub fn session_to_auth_profile(session: &MicrosoftSession) -> AuthProfile {
    AuthProfile {
        username: session.username.clone(),
        uuid: session.uuid.clone(),
        access_token: session.access_token.clone(),
        user_type: "msa".to_string(),
        is_offline: false,
    }
}

async fn exchange_ms_token_for_mc(
    state: &AppState,
    client_id: &str,
    ms_access_token: &str,
    refresh_token: &str,
) -> LaikaResult<MicrosoftSession> {
    let xbl_body = serde_json::json!({
        "Properties": {
            "AuthMethod": "RPS",
            "SiteName": "user.auth.xboxlive.com",
            "RpsTicket": format!("d={ms_access_token}")
        },
        "RelyingParty": "http://auth.xboxlive.com",
        "TokenType": "JWT"
    });

    let xbl: XboxAuthResponse = state
        .http
        .post(XBL_AUTH_URL)
        .json(&xbl_body)
        .send()
        .await?
        .error_for_status()?
        .json()
        .await?;

    let uhs = xbl
        .display_claims
        .xui
        .first()
        .map(|x| x.uhs.clone())
        .ok_or_else(|| LaikaError::Other("Xbox Live no devolvió user hash (uhs)".to_string()))?;

    let xsts_body = serde_json::json!({
        "Properties": {
            "SandboxId": "RETAIL",
            "UserTokens": [xbl.token]
        },
        "RelyingParty": "rp://api.minecraftservices.com/",
        "TokenType": "JWT"
    });

    let xsts_resp = state.http.post(XSTS_AUTH_URL).json(&xsts_body).send().await?;
    if !xsts_resp.status().is_success() {
        let err_code = xsts_resp
            .json::<XstsErrorResponse>()
            .await
            .ok()
            .and_then(|e| e.x_err);
        let msg = match err_code {
            Some(2148916233) => "Esta cuenta Microsoft no tiene perfil de Xbox. Crea uno en xbox.com primero.",
            Some(2148916235) => "Xbox Live no está disponible en tu país o región.",
            Some(2148916238) => "Cuenta de menor de edad: requiere ser agregada a un grupo familiar en Microsoft.",
            _ => "No se pudo autorizar con Xbox Live (XSTS).",
        };
        return Err(LaikaError::Other(msg.to_string()));
    }

    let xsts: XboxAuthResponse = xsts_resp.json().await?;
    let mc_body = serde_json::json!({
        "identityToken": format!("XBL3.0 x={uhs};{}", xsts.token)
    });

    let mc_login: McLoginResponse = state
        .http
        .post(MC_LOGIN_XBOX_URL)
        .json(&mc_body)
        .send()
        .await?
        .error_for_status()?
        .json()
        .await?;

    let profile_resp = state
        .http
        .get(MC_PROFILE_URL)
        .bearer_auth(&mc_login.access_token)
        .send()
        .await?;

    if !profile_resp.status().is_success() {
        return Err(LaikaError::Other(
            "Esta cuenta Microsoft no tiene una copia de Minecraft: Java Edition.".to_string(),
        ));
    }

    let profile: McProfileResponse = profile_resp.json().await?;
    Ok(MicrosoftSession {
        client_id: client_id.to_string(),
        username: profile.name,
        uuid: profile.id,
        access_token: mc_login.access_token,
        refresh_token: refresh_token.to_string(),
        expires_at: now_unix_secs() + mc_login.expires_in,
    })
}
