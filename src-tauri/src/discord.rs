use serde_json::json;
use std::io::{Read, Write};
use std::sync::{Mutex, OnceLock};
use std::time::{SystemTime, UNIX_EPOCH};
use uuid::Uuid;

const DEFAULT_DISCORD_APP_ID: &str = "1355622854695358565";

#[cfg(target_os = "windows")]
type PipeHandle = std::fs::File;

#[cfg(not(target_os = "windows"))]
type PipeHandle = ();

static ACTIVE_PIPE: OnceLock<Mutex<Option<PipeHandle>>> = OnceLock::new();

fn pipe_slot() -> &'static Mutex<Option<PipeHandle>> {
    ACTIVE_PIPE.get_or_init(|| Mutex::new(None))
}

pub fn set_playing_presence(
    instance_name: String,
    mc_version: String,
    loader_label: String,
    server_addr: Option<String>,
) {
    std::thread::spawn(move || {
        #[cfg(target_os = "windows")]
        {
            let _ = set_presence_windows(&instance_name, &mc_version, &loader_label, server_addr.as_deref());
        }
        #[cfg(not(target_os = "windows"))]
        {
            let _ = (instance_name, mc_version, loader_label, server_addr);
        }
    });
}

pub fn clear_presence() {
    std::thread::spawn(|| {
        #[cfg(target_os = "windows")]
        {
            if let Ok(mut guard) = pipe_slot().lock() {
                if let Some(mut pipe) = guard.take() {
                    let payload = json!({
                        "cmd": "SET_ACTIVITY",
                        "args": {
                            "pid": std::process::id(),
                            "activity": null
                        },
                        "nonce": Uuid::new_v4().to_string()
                    });
                    let _ = send_frame(&mut pipe, 1, &payload.to_string());
                }
            }
        }
    });
}

#[cfg(target_os = "windows")]
fn set_presence_windows(
    instance_name: &str,
    mc_version: &str,
    loader_label: &str,
    server_addr: Option<&str>,
) -> std::io::Result<()> {
    let mut pipe = connect_discord_pipe()?;
    let handshake = json!({
        "v": 1,
        "client_id": DEFAULT_DISCORD_APP_ID
    });
    send_frame(&mut pipe, 0, &handshake.to_string())?;
    let _ = read_frame(&mut pipe);

    let now = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_secs())
        .unwrap_or(0);

    let details = match server_addr.map(str::trim).filter(|s| !s.is_empty()) {
        Some(addr) => format!("{instance_name} · {addr}"),
        None => format!("Playing {instance_name}"),
    };
    let state = format!("Minecraft {mc_version} ({})", loader_label.to_uppercase());

    let payload = json!({
        "cmd": "SET_ACTIVITY",
        "args": {
            "pid": std::process::id(),
            "activity": {
                "details": details,
                "state": state,
                "timestamps": { "start": now },
                "assets": {
                    "large_image": "laikamc",
                    "large_text": "LaikaMC Launcher"
                }
            }
        },
        "nonce": Uuid::new_v4().to_string()
    });
    send_frame(&mut pipe, 1, &payload.to_string())?;
    let _ = read_frame(&mut pipe);

    if let Ok(mut guard) = pipe_slot().lock() {
        *guard = Some(pipe);
    }
    Ok(())
}

#[cfg(target_os = "windows")]
fn connect_discord_pipe() -> std::io::Result<std::fs::File> {
    let mut last_err = std::io::Error::new(std::io::ErrorKind::NotFound, "Discord IPC not found");
    for idx in 0..10 {
        let path = format!(r"\\.\pipe\discord-ipc-{idx}");
        match std::fs::OpenOptions::new().read(true).write(true).open(&path) {
            Ok(file) => return Ok(file),
            Err(err) => last_err = err,
        }
    }
    Err(last_err)
}

#[cfg(target_os = "windows")]
fn send_frame(pipe: &mut std::fs::File, opcode: u32, json_body: &str) -> std::io::Result<()> {
    let bytes = json_body.as_bytes();
    let mut header = [0u8; 8];
    header[..4].copy_from_slice(&opcode.to_le_bytes());
    header[4..8].copy_from_slice(&(bytes.len() as u32).to_le_bytes());
    pipe.write_all(&header)?;
    pipe.write_all(bytes)?;
    pipe.flush()
}

#[cfg(target_os = "windows")]
fn read_frame(pipe: &mut std::fs::File) -> std::io::Result<String> {
    let mut header = [0u8; 8];
    pipe.read_exact(&mut header)?;
    let len = u32::from_le_bytes([header[4], header[5], header[6], header[7]]) as usize;
    let capped = len.min(64 * 1024);
    let mut buf = vec![0u8; capped];
    pipe.read_exact(&mut buf)?;
    Ok(String::from_utf8_lossy(&buf).to_string())
}
