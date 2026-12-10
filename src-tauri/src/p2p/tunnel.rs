use crate::error::{LaikaError, LaikaResult};
use crate::p2p::lan_discovery::run_lan_broadcaster;
use crate::p2p::ticket::{decode_room_ticket, encode_room_ticket};
use crate::p2p::{ActiveSession, P2pManager, P2pMode, P2pStatus, validate_relay_url, ALPN};
use iroh::endpoint::{presets, Connection};
use iroh::{Endpoint, EndpointAddr, RelayMap, RelayMode};
use std::sync::atomic::{AtomicUsize, Ordering};
use std::sync::Arc;
use std::time::Duration;
use tauri::{AppHandle, Emitter};
use tokio::net::{TcpListener, TcpStream};
use tokio::sync::{watch, Mutex};

struct PeerCounterGuard {
    counter: Arc<AtomicUsize>,
    manager: Arc<P2pManager>,
    app: AppHandle,
}

impl PeerCounterGuard {
    fn acquire(counter: Arc<AtomicUsize>, manager: Arc<P2pManager>, app: AppHandle) -> Self {
        counter.fetch_add(1, Ordering::Relaxed);
        emit_status_async(manager.clone(), app.clone());
        Self {
            counter,
            manager,
            app,
        }
    }
}

impl Drop for PeerCounterGuard {
    fn drop(&mut self) {
        self.counter.fetch_sub(1, Ordering::Relaxed);
        emit_status_async(self.manager.clone(), self.app.clone());
    }
}

fn emit_status_async(manager: Arc<P2pManager>, app: AppHandle) {
    tokio::spawn(async move {
        let status = manager.status().await;
        let _ = app.emit("p2p-status", &status);
    });
}

async fn build_endpoint(custom_relay_url: Option<&str>) -> LaikaResult<(Endpoint, bool)> {
    let mut builder = Endpoint::builder(presets::N0).alpns(vec![ALPN.to_vec()]);
    let using_custom = if let Some(raw) = custom_relay_url.map(str::trim).filter(|s| !s.is_empty())
    {
        let parsed = validate_relay_url(raw)?;
        builder = builder.relay_mode(RelayMode::Custom(RelayMap::from_iter([parsed])));
        true
    } else {
        false
    };

    let endpoint = builder
        .bind()
        .await
        .map_err(|e| LaikaError::P2p(format!("Failed to initialize P2P endpoint: {e}")))?;

    // Wait briefly so relay & direct addresses populate before creating tickets or dialing
    let _ = tokio::time::timeout(Duration::from_secs(5), endpoint.online()).await;
    Ok((endpoint, using_custom))
}

async fn bridge_tcp_and_quic(
    mut tcp: TcpStream,
    mut send: iroh::endpoint::SendStream,
    mut recv: iroh::endpoint::RecvStream,
) {
    let _ = tcp.set_nodelay(true);
    let (mut tcp_read, mut tcp_write) = tcp.split();

    let c2s = async {
        let _ = tokio::io::copy(&mut tcp_read, &mut send).await;
        let _ = send.finish();
    };
    let s2c = async {
        let _ = tokio::io::copy(&mut recv, &mut tcp_write).await;
    };

    tokio::join!(c2s, s2c);
}

pub async fn start_hosting(
    manager: Arc<P2pManager>,
    app: AppHandle,
    world_name: String,
    target_port: u16,
    custom_relay_url: Option<String>,
) -> LaikaResult<P2pStatus> {
    if target_port == 0 {
        return Err(LaikaError::Validation(
            "LAN port must be between 1 and 65535".to_string(),
        ));
    }
    let clean_name = if world_name.trim().is_empty() {
        format!("Minecraft LAN ({target_port})")
    } else {
        world_name.trim().to_string()
    };

    manager.stop().await;

    let (endpoint, custom_relay) = build_endpoint(custom_relay_url.as_deref()).await?;
    let addr = endpoint.addr();
    let relay_url = addr.relay_urls().next().map(|u| u.to_string());
    let room_code = encode_room_ticket(&clean_name, addr)?;

    let (shutdown_tx, mut shutdown_rx) = watch::channel(false);
    let peers = Arc::new(AtomicUsize::new(0));

    let ep_accept = endpoint.clone();
    let peers_accept = peers.clone();
    let manager_accept = manager.clone();
    let app_accept = app.clone();

    let accept_task = tokio::spawn(async move {
        loop {
            tokio::select! {
                incoming_opt = ep_accept.accept() => {
                    let Some(incoming) = incoming_opt else { break; };
                    let peers_conn = peers_accept.clone();
                    let mgr_conn = manager_accept.clone();
                    let app_conn = app_accept.clone();
                    tokio::spawn(async move {
                        let Ok(conn) = incoming.await else { return; };
                        while let Ok((send, recv)) = conn.accept_bi().await {
                            let peers_s = peers_conn.clone();
                            let mgr_s = mgr_conn.clone();
                            let app_s = app_conn.clone();
                            tokio::spawn(async move {
                                let Ok(tcp) = TcpStream::connect(("127.0.0.1", target_port)).await else {
                                    return;
                                };
                                let _guard = PeerCounterGuard::acquire(peers_s, mgr_s, app_s);
                                bridge_tcp_and_quic(tcp, send, recv).await;
                            });
                        }
                    });
                }
                _ = shutdown_rx.changed() => {
                    if *shutdown_rx.borrow() {
                        break;
                    }
                }
            }
        }
    });

    let status = P2pStatus {
        mode: P2pMode::Hosting,
        room_code: Some(room_code),
        world_name: Some(clean_name),
        target_port: Some(target_port),
        local_port: None,
        connected_peers: 0,
        relay_url,
        custom_relay,
    };

    *manager.status.write().await = status.clone();
    *manager.session.lock().await = Some(ActiveSession {
        shutdown_tx,
        tasks: vec![accept_task],
        endpoint,
        peers,
    });
    let _ = app.emit("p2p-status", &status);
    Ok(status)
}

async fn open_or_reconnect(
    endpoint: &Endpoint,
    remote_addr: &EndpointAddr,
    conn_slot: &Mutex<Option<Connection>>,
) -> LaikaResult<(iroh::endpoint::SendStream, iroh::endpoint::RecvStream)> {
    {
        let existing = conn_slot.lock().await.clone();
        if let Some(conn) = existing {
            if let Ok(bi) = conn.open_bi().await {
                return Ok(bi);
            }
        }
    }

    let fresh = tokio::time::timeout(
        Duration::from_secs(12),
        endpoint.connect(remote_addr.clone(), ALPN),
    )
    .await
    .map_err(|_| LaikaError::P2p("Timed out connecting to host".to_string()))?
    .map_err(|e| LaikaError::P2p(format!("Could not connect to host: {e}")))?;

    let bi = fresh
        .open_bi()
        .await
        .map_err(|e| LaikaError::P2p(format!("Failed to open tunnel stream: {e}")))?;
    *conn_slot.lock().await = Some(fresh);
    Ok(bi)
}

pub async fn join_room(
    manager: Arc<P2pManager>,
    app: AppHandle,
    room_code: String,
    custom_relay_url: Option<String>,
) -> LaikaResult<P2pStatus> {
    let ticket = decode_room_ticket(&room_code)?;
    manager.stop().await;

    let (endpoint, custom_relay) = build_endpoint(custom_relay_url.as_deref()).await?;
    let relay_url = endpoint.addr().relay_urls().next().map(|u| u.to_string());

    let initial_conn = tokio::time::timeout(
        Duration::from_secs(15),
        endpoint.connect(ticket.addr.clone(), ALPN),
    )
    .await
    .map_err(|_| {
        LaikaError::P2p("Timed out connecting to room. Check that the host is still open.".to_string())
    })?
    .map_err(|e| LaikaError::P2p(format!("Failed to connect to room: {e}")))?;

    let listener = TcpListener::bind(("127.0.0.1", 0))
        .await
        .map_err(|e| LaikaError::P2p(format!("Failed to bind local proxy port: {e}")))?;
    let local_port = listener
        .local_addr()
        .map_err(|e| LaikaError::P2p(format!("Failed to read local proxy port: {e}")))?
        .port();

    let (shutdown_tx, shutdown_rx_tcp) = watch::channel(false);
    let shutdown_rx_lan = shutdown_tx.subscribe();
    let peers = Arc::new(AtomicUsize::new(0));
    let conn_slot = Arc::new(Mutex::new(Some(initial_conn)));

    let world_name = if ticket.name.is_empty() {
        "Friend's LAN World".to_string()
    } else {
        ticket.name.clone()
    };

    let lan_task = tokio::spawn(run_lan_broadcaster(
        world_name.clone(),
        local_port,
        shutdown_rx_lan,
    ));

    let ep_proxy = endpoint.clone();
    let remote_addr = ticket.addr.clone();
    let peers_proxy = peers.clone();
    let manager_proxy = manager.clone();
    let app_proxy = app.clone();
    let mut rx_tcp = shutdown_rx_tcp;

    let tcp_task = tokio::spawn(async move {
        loop {
            tokio::select! {
                accepted = listener.accept() => {
                    let Ok((tcp, _)) = accepted else { break; };
                    let ep_c = ep_proxy.clone();
                    let addr_c = remote_addr.clone();
                    let slot_c = conn_slot.clone();
                    let peers_c = peers_proxy.clone();
                    let mgr_c = manager_proxy.clone();
                    let app_c = app_proxy.clone();
                    tokio::spawn(async move {
                        let Ok((send, recv)) = open_or_reconnect(&ep_c, &addr_c, &slot_c).await else {
                            return;
                        };
                        let _guard = PeerCounterGuard::acquire(peers_c, mgr_c, app_c);
                        bridge_tcp_and_quic(tcp, send, recv).await;
                    });
                }
                _ = rx_tcp.changed() => {
                    if *rx_tcp.borrow() {
                        break;
                    }
                }
            }
        }
    });

    let status = P2pStatus {
        mode: P2pMode::Joined,
        room_code: Some(room_code.trim().to_string()),
        world_name: Some(world_name),
        target_port: None,
        local_port: Some(local_port),
        connected_peers: 0,
        relay_url,
        custom_relay,
    };

    *manager.status.write().await = status.clone();
    *manager.session.lock().await = Some(ActiveSession {
        shutdown_tx,
        tasks: vec![lan_task, tcp_task],
        endpoint,
        peers,
    });
    let _ = app.emit("p2p-status", &status);
    Ok(status)
}
