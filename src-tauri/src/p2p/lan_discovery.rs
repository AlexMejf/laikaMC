use crate::error::{LaikaError, LaikaResult};
use crate::p2p::DetectedLanWorld;
use socket2::{Domain, Protocol, Socket, Type};
use std::collections::HashMap;
use std::net::{Ipv4Addr, SocketAddr, SocketAddrV4, UdpSocket};
use std::time::{Duration, Instant, SystemTime, UNIX_EPOCH};
use tokio::sync::watch;

pub const MC_LAN_MULTICAST_ADDR: Ipv4Addr = Ipv4Addr::new(224, 0, 2, 60);
pub const MC_LAN_PORT: u16 = 4445;
pub const LAIKA_LAN_TAG: &str = "[LaikaMC]";

/// Parses a Minecraft LAN announcement packet:
/// `[MOTD]My World[/MOTD][AD]54321[/AD]`
pub fn parse_lan_announcement(payload: &str) -> Option<(String, u16)> {
    let motd_start = payload.find("[MOTD]")? + "[MOTD]".len();
    let motd_end = payload[motd_start..].find("[/MOTD]")? + motd_start;
    let motd = payload[motd_start..motd_end].trim().to_string();

    let ad_start = payload.find("[AD]")? + "[AD]".len();
    let ad_end = payload[ad_start..].find("[/AD]")? + ad_start;
    let port_str = payload[ad_start..ad_end].trim();
    let port = port_str.parse::<u16>().ok()?;
    if port == 0 {
        return None;
    }

    Some((motd, port))
}

pub fn format_lan_announcement(world_name: &str, port: u16) -> String {
    let clean_name = world_name
        .replace("[MOTD]", "")
        .replace("[/MOTD]", "")
        .replace("[AD]", "")
        .replace("[/AD]", "")
        .trim()
        .to_string();
    let display = if clean_name.is_empty() {
        format!("LAN World {LAIKA_LAN_TAG}")
    } else {
        format!("{clean_name} {LAIKA_LAN_TAG}")
    };
    format!("[MOTD]{display}[/MOTD][AD]{port}[/AD]")
}

fn bind_multicast_listener() -> LaikaResult<UdpSocket> {
    let socket = Socket::new(Domain::IPV4, Type::DGRAM, Some(Protocol::UDP))
        .map_err(|e| LaikaError::P2p(format!("Failed to create LAN scanner socket: {e}")))?;
    socket
        .set_reuse_address(true)
        .map_err(|e| LaikaError::P2p(format!("Failed to set SO_REUSEADDR: {e}")))?;
    let bind_addr = SocketAddrV4::new(Ipv4Addr::UNSPECIFIED, MC_LAN_PORT);
    socket
        .bind(&bind_addr.into())
        .map_err(|e| LaikaError::P2p(format!("Failed to bind UDP port 4445: {e}")))?;
    socket
        .join_multicast_v4(&MC_LAN_MULTICAST_ADDR, &Ipv4Addr::UNSPECIFIED)
        .map_err(|e| LaikaError::P2p(format!("Failed to join Minecraft LAN multicast: {e}")))?;
    socket
        .set_read_timeout(Some(Duration::from_millis(200)))
        .map_err(|e| LaikaError::P2p(format!("Failed to set socket timeout: {e}")))?;

    Ok(socket.into())
}

/// Listens briefly on 224.0.2.60:4445 for local Minecraft LAN worlds.
/// Minecraft broadcasts every ~1.5 seconds, so 1900ms captures active worlds reliably.
pub async fn scan_lan_worlds(duration_ms: u64) -> LaikaResult<Vec<DetectedLanWorld>> {
    tokio::task::spawn_blocking(move || scan_lan_worlds_blocking(duration_ms))
        .await
        .map_err(|e| LaikaError::P2p(format!("LAN scanner task failed: {e}")))?
}

fn scan_lan_worlds_blocking(duration_ms: u64) -> LaikaResult<Vec<DetectedLanWorld>> {
    let sock = bind_multicast_listener()?;
    let deadline = Instant::now() + Duration::from_millis(duration_ms.clamp(500, 5000));
    let mut found: HashMap<u16, DetectedLanWorld> = HashMap::new();
    let mut buf = [0u8; 1024];

    while Instant::now() < deadline {
        match sock.recv_from(&mut buf) {
            Ok((len, _addr)) => {
                if let Ok(text) = std::str::from_utf8(&buf[..len]) {
                    if let Some((motd, port)) = parse_lan_announcement(text) {
                        // Skip our own re-broadcasted guest proxy announcements
                        if motd.contains(LAIKA_LAN_TAG) {
                            continue;
                        }
                        let now_epoch = SystemTime::now()
                            .duration_since(UNIX_EPOCH)
                            .map(|d| d.as_secs())
                            .unwrap_or(0);
                        found.insert(
                            port,
                            DetectedLanWorld {
                                motd,
                                port,
                                last_seen_epoch: now_epoch,
                            },
                        );
                    }
                }
            }
            Err(err)
                if err.kind() == std::io::ErrorKind::WouldBlock
                    || err.kind() == std::io::ErrorKind::TimedOut => {}
            Err(_) => break,
        }
    }

    let mut list: Vec<DetectedLanWorld> = found.into_values().collect();
    list.sort_by_key(|w| w.port);
    Ok(list)
}

/// Continuously broadcasts a local LAN world announcement on 224.0.2.60:4445
/// so the local Minecraft client automatically sees the friend's world in Multiplayer.
pub async fn run_lan_broadcaster(
    world_name: String,
    local_port: u16,
    mut shutdown_rx: watch::Receiver<bool>,
) {
    let payload = format_lan_announcement(&world_name, local_port);
    let target = SocketAddr::V4(SocketAddrV4::new(MC_LAN_MULTICAST_ADDR, MC_LAN_PORT));
    let Ok(sock) = tokio::net::UdpSocket::bind("0.0.0.0:0").await else {
        return;
    };
    let _ = sock.set_multicast_loop_v4(true);
    let _ = sock.set_multicast_ttl_v4(1);

    let mut interval = tokio::time::interval(Duration::from_millis(1500));
    loop {
        tokio::select! {
            _ = interval.tick() => {
                let _ = sock.send_to(payload.as_bytes(), target).await;
            }
            _ = shutdown_rx.changed() => {
                if *shutdown_rx.borrow() {
                    break;
                }
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parses_valid_minecraft_lan_packet() {
        let packet = "[MOTD]Alex - Survival World[/MOTD][AD]51234[/AD]";
        let parsed = parse_lan_announcement(packet);
        assert_eq!(parsed, Some(("Alex - Survival World".to_string(), 51234)));
    }

    #[test]
    fn rejects_malformed_or_zero_port() {
        assert_eq!(parse_lan_announcement("[MOTD]Test[/MOTD][AD]0[/AD]"), None);
        assert_eq!(parse_lan_announcement("invalid packet"), None);
    }

    #[test]
    fn formats_and_roundtrips_announcement() {
        let msg = format_lan_announcement("Mi Mundo", 25565);
        let parsed = parse_lan_announcement(&msg);
        assert_eq!(
            parsed,
            Some(("Mi Mundo [LaikaMC]".to_string(), 25565))
        );
    }
}
