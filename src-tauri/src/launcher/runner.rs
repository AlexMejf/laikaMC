use crate::error::{LaikaError, LaikaResult};
use serde::Serialize;
use std::path::Path;
use std::process::Stdio;
use tauri::{AppHandle, Emitter};
use tokio::io::{AsyncBufReadExt, BufReader};
use tokio::process::Command;

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct GameLogEvent {
    pub instance_id: String,
    pub stream: String,
    pub line: String,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct GameExitEvent {
    pub instance_id: String,
    pub code: Option<i32>,
}

pub async fn spawn_game_process(
    app: AppHandle,
    instance_id: String,
    java_path: &Path,
    game_dir: &Path,
    args: &[String],
    restore_on_exit: bool,
) -> LaikaResult<u32> {
    tokio::fs::create_dir_all(game_dir).await?;

    let mut cmd = Command::new(java_path);
    cmd.args(args)
        .current_dir(game_dir)
        .stdout(Stdio::piped())
        .stderr(Stdio::piped());

    #[cfg(target_os = "windows")]
    {
        cmd.creation_flags(0x08000000);
    }

    let mut child = cmd
        .spawn()
        .map_err(|e| LaikaError::Launch(format!("No se pudo iniciar Java: {e}")))?;

    let pid = child.id().unwrap_or(0);

    if let Some(stdout) = child.stdout.take() {
        let app_clone = app.clone();
        let id_clone = instance_id.clone();
        tokio::spawn(async move {
            let mut lines = BufReader::new(stdout).lines();
            while let Ok(Some(line)) = lines.next_line().await {
                let _ = app_clone.emit(
                    "game-log",
                    GameLogEvent {
                        instance_id: id_clone.clone(),
                        stream: "stdout".to_string(),
                        line,
                    },
                );
            }
        });
    }

    if let Some(stderr) = child.stderr.take() {
        let app_clone = app.clone();
        let id_clone = instance_id.clone();
        tokio::spawn(async move {
            let mut lines = BufReader::new(stderr).lines();
            while let Ok(Some(line)) = lines.next_line().await {
                let _ = app_clone.emit(
                    "game-log",
                    GameLogEvent {
                        instance_id: id_clone.clone(),
                        stream: "stderr".to_string(),
                        line,
                    },
                );
            }
        });
    }

    tokio::spawn(async move {
        let code = match child.wait().await {
            Ok(status) => status.code(),
            Err(_) => None,
        };
        let _ = app.emit("game-exit", GameExitEvent { instance_id, code });
        crate::discord::clear_presence();
        if restore_on_exit {
            crate::show_main_window(&app);
        }
    });

    Ok(pid)
}
