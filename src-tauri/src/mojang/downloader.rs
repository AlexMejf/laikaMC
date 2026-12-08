use crate::error::{LaikaError, LaikaResult};
use futures::stream::{self, StreamExt};
use serde::Serialize;
use sha1::{Digest as Sha1Digest, Sha1};
use sha2::Sha512;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicUsize, Ordering};
use std::sync::Arc;
use tauri::{AppHandle, Emitter};
use tokio::io::AsyncWriteExt;
use tokio::sync::Semaphore;

pub const DEFAULT_CONCURRENCY: usize = 16;
const MAX_RETRIES: usize = 3;

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DownloadProgress {
    pub stage: String,
    pub current_file: String,
    pub completed: usize,
    pub total: usize,
}

#[derive(Clone)]
pub struct ProgressEmitter {
    app: AppHandle,
}

impl ProgressEmitter {
    pub fn new(app: AppHandle) -> Self {
        Self { app }
    }

    pub fn emit(&self, stage: &str, current_file: &str, completed: usize, total: usize) {
        let payload = DownloadProgress {
            stage: stage.to_string(),
            current_file: current_file.to_string(),
            completed,
            total,
        };
        let _ = self.app.emit("download-progress", payload);
    }
}

#[derive(Debug, Clone)]
pub struct DownloadTask {
    pub url: String,
    pub dest: PathBuf,
    pub sha1: Option<String>,
    pub sha512: Option<String>,
    pub label: String,
}

pub async fn verify_file_sha1(path: &Path, expected: &str) -> LaikaResult<bool> {
    if !path.is_file() {
        return Ok(false);
    }
    let data = tokio::fs::read(path).await?;
    let mut hasher = Sha1::new();
    hasher.update(&data);
    let actual = hex::encode(hasher.finalize());
    Ok(actual.eq_ignore_ascii_case(expected))
}

pub async fn verify_file_sha512(path: &Path, expected: &str) -> LaikaResult<bool> {
    if !path.is_file() {
        return Ok(false);
    }
    let data = tokio::fs::read(path).await?;
    let mut hasher = Sha512::new();
    hasher.update(&data);
    let actual = hex::encode(hasher.finalize());
    Ok(actual.eq_ignore_ascii_case(expected))
}

pub async fn download_single(client: &reqwest::Client, task: &DownloadTask) -> LaikaResult<()> {
    if is_valid_existing(task).await? {
        return Ok(());
    }

    if let Some(parent) = task.dest.parent() {
        tokio::fs::create_dir_all(parent).await?;
    }

    let mut last_err: Option<LaikaError> = None;

    for attempt in 1..=MAX_RETRIES {
        match attempt_download(client, task).await {
            Ok(()) => return Ok(()),
            Err(err) => {
                last_err = Some(err);
                if attempt < MAX_RETRIES {
                    let backoff_ms = 300 * attempt as u64;
                    tokio::time::sleep(std::time::Duration::from_millis(backoff_ms)).await;
                }
            }
        }
    }

    Err(last_err.unwrap_or_else(|| {
        LaikaError::Other(format!("Fallo al descargar {}", task.label))
    }))
}

async fn is_valid_existing(task: &DownloadTask) -> LaikaResult<bool> {
    if !task.dest.is_file() {
        return Ok(false);
    }
    if let Some(expected) = &task.sha1 {
        return verify_file_sha1(&task.dest, expected).await;
    }
    if let Some(expected) = &task.sha512 {
        return verify_file_sha512(&task.dest, expected).await;
    }
    Ok(true)
}

async fn attempt_download(client: &reqwest::Client, task: &DownloadTask) -> LaikaResult<()> {
    let response = client.get(&task.url).send().await?.error_for_status()?;
    let bytes = response.bytes().await?;

    if let Some(expected) = &task.sha1 {
        let mut hasher = Sha1::new();
        hasher.update(&bytes);
        let actual = hex::encode(hasher.finalize());
        if !actual.eq_ignore_ascii_case(expected) {
            return Err(LaikaError::HashMismatch {
                file: task.label.clone(),
                expected: expected.clone(),
                actual,
            });
        }
    }

    if let Some(expected) = &task.sha512 {
        let mut hasher = Sha512::new();
        hasher.update(&bytes);
        let actual = hex::encode(hasher.finalize());
        if !actual.eq_ignore_ascii_case(expected) {
            return Err(LaikaError::HashMismatch {
                file: task.label.clone(),
                expected: expected.clone(),
                actual,
            });
        }
    }

    let tmp_path = task.dest.with_extension("part");
    let mut file = tokio::fs::File::create(&tmp_path).await?;
    file.write_all(&bytes).await?;
    file.flush().await?;
    drop(file);
    tokio::fs::rename(&tmp_path, &task.dest).await?;
    Ok(())
}

pub async fn download_batch(
    client: &reqwest::Client,
    tasks: Vec<DownloadTask>,
    stage: &str,
    emitter: Option<&ProgressEmitter>,
) -> LaikaResult<()> {
    let total = tasks.len();
    if total == 0 {
        return Ok(());
    }

    if let Some(em) = emitter {
        em.emit(stage, "Iniciando...", 0, total);
    }

    let semaphore = Arc::new(Semaphore::new(DEFAULT_CONCURRENCY));
    let completed = Arc::new(AtomicUsize::new(0));
    let stage_owned = stage.to_string();

    let results: Vec<LaikaResult<()>> = stream::iter(tasks)
        .map(|task| {
            let sem = Arc::clone(&semaphore);
            let done = Arc::clone(&completed);
            let http = client.clone();
            let em = emitter.cloned();
            let stage_name = stage_owned.clone();

            async move {
                let _permit = sem
                    .acquire()
                    .await
                    .map_err(|e| LaikaError::Other(e.to_string()))?;

                download_single(&http, &task).await?;
                let current = done.fetch_add(1, Ordering::SeqCst) + 1;
                if let Some(progress) = em {
                    progress.emit(&stage_name, &task.label, current, total);
                }
                Ok(())
            }
        })
        .buffer_unordered(DEFAULT_CONCURRENCY)
        .collect()
        .await;

    for res in results {
        res?;
    }

    Ok(())
}
