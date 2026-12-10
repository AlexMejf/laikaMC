pub mod lan_discovery;
pub mod ticket;
pub mod tunnel;

use crate::error::{LaikaError, LaikaResult};
use iroh::RelayUrl;
use serde::{Deserialize, Serialize};
use std::sync::atomic::{AtomicUsize, Ordering};
use std::sync::Arc;
use tokio::sync::{watch, Mutex, RwLock};
use tokio::task::JoinHandle;

pub const ALPN: &[u8] = b"laikamc/lan/1";

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "lowercase")]
pub enum P2pMode {
    Idle,
    Hosting,
    Joined,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DetectedLanWorld {
    pub motd: String,
    pub port: u16,
    pub last_seen_epoch: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct P2pStatus {
    pub mode: P2pMode,
    pub room_code: Option<String>,
    pub world_name: Option<String>,
    pub target_port: Option<u16>,
    pub local_port: Option<u16>,
    pub connected_peers: usize,
    pub relay_url: Option<String>,
    pub custom_relay: bool,
}

impl Default for P2pStatus {
    fn default() -> Self {
        Self {
            mode: P2pMode::Idle,
            room_code: None,
            world_name: None,
            target_port: None,
            local_port: None,
            connected_peers: 0,
            relay_url: None,
            custom_relay: false,
        }
    }
}

pub(crate) struct ActiveSession {
    pub shutdown_tx: watch::Sender<bool>,
    pub tasks: Vec<JoinHandle<()>>,
    pub endpoint: iroh::Endpoint,
    pub peers: Arc<AtomicUsize>,
}

pub struct P2pManager {
    pub(crate) status: RwLock<P2pStatus>,
    pub(crate) session: Mutex<Option<ActiveSession>>,
}

impl P2pManager {
    pub fn new() -> Self {
        Self {
            status: RwLock::new(P2pStatus::default()),
            session: Mutex::new(None),
        }
    }

    pub async fn status(&self) -> P2pStatus {
        let mut st = self.status.read().await.clone();
        if let Some(ref active) = *self.session.lock().await {
            st.connected_peers = active.peers.load(Ordering::Relaxed);
        }
        st
    }

    pub async fn stop(&self) -> P2pStatus {
        let prev = self.session.lock().await.take();
        if let Some(active) = prev {
            let _ = active.shutdown_tx.send(true);
            for task in active.tasks {
                task.abort();
            }
            let _ = tokio::time::timeout(
                std::time::Duration::from_secs(2),
                active.endpoint.close(),
            )
            .await;
        }
        let idle = P2pStatus::default();
        *self.status.write().await = idle.clone();
        idle
    }
}

impl Default for P2pManager {
    fn default() -> Self {
        Self::new()
    }
}

pub fn validate_relay_url(raw: &str) -> LaikaResult<RelayUrl> {
    let trimmed = raw.trim();
    if !trimmed.starts_with("https://") && !trimmed.starts_with("http://") {
        return Err(LaikaError::Validation(
            "Custom relay URL must start with https:// or http://".to_string(),
        ));
    }
    trimmed
        .parse::<RelayUrl>()
        .map_err(|e| LaikaError::Validation(format!("Invalid relay URL: {e}")))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn validates_relay_urls() {
        assert!(validate_relay_url("https://relay.example.com").is_ok());
        assert!(validate_relay_url("http://127.0.0.1:3340").is_ok());
        assert!(validate_relay_url("ftp://relay.example.com").is_err());
        assert!(validate_relay_url("not-a-url").is_err());
    }
}
