use crate::error::{LaikaError, LaikaResult};
use base64::engine::general_purpose::URL_SAFE_NO_PAD;
use base64::Engine;
use flate2::read::DeflateDecoder;
use flate2::write::DeflateEncoder;
use flate2::Compression;
use iroh::EndpointAddr;
use serde::{Deserialize, Serialize};
use std::io::{Read, Write};

pub const ROOM_CODE_PREFIX: &str = "LAN1_";
const MAX_TICKET_BYTES: usize = 16 * 1024;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct RoomTicket {
    pub v: u8,
    pub name: String,
    pub addr: EndpointAddr,
}

pub fn encode_room_ticket(world_name: &str, addr: EndpointAddr) -> LaikaResult<String> {
    let ticket = RoomTicket {
        v: 1,
        name: world_name.trim().to_string(),
        addr,
    };
    let json = serde_json::to_vec(&ticket)?;
    let mut encoder = DeflateEncoder::new(Vec::new(), Compression::best());
    encoder
        .write_all(&json)
        .map_err(|e| LaikaError::P2p(format!("Failed to compress room code: {e}")))?;
    let compressed = encoder
        .finish()
        .map_err(|e| LaikaError::P2p(format!("Failed to finalize room code: {e}")))?;
    Ok(format!("{ROOM_CODE_PREFIX}{}", URL_SAFE_NO_PAD.encode(compressed)))
}

pub fn decode_room_ticket(raw: &str) -> LaikaResult<RoomTicket> {
    let trimmed = raw.trim();
    let encoded = trimmed.strip_prefix(ROOM_CODE_PREFIX).ok_or_else(|| {
        LaikaError::P2p("Invalid room code format (expected LAN1_...)".to_string())
    })?;

    let compressed = URL_SAFE_NO_PAD
        .decode(encoded)
        .map_err(|_| LaikaError::P2p("Room code contains invalid characters".to_string()))?;

    let mut decoder = DeflateDecoder::new(&compressed[..]);
    let mut buf = Vec::new();
    let mut limited = (&mut decoder).take((MAX_TICKET_BYTES + 1) as u64);
    limited
        .read_to_end(&mut buf)
        .map_err(|_| LaikaError::P2p("Room code is corrupted".to_string()))?;

    if buf.len() > MAX_TICKET_BYTES {
        return Err(LaikaError::P2p("Room code exceeds maximum size".to_string()));
    }

    let ticket: RoomTicket = serde_json::from_slice(&buf)
        .map_err(|_| LaikaError::P2p("Room code payload is invalid".to_string()))?;

    if ticket.v != 1 {
        return Err(LaikaError::P2p(format!(
            "Unsupported room code version: {}",
            ticket.v
        )));
    }

    Ok(ticket)
}

#[cfg(test)]
mod tests {
    use super::*;
    use iroh::SecretKey;

    #[test]
    fn roundtrips_room_ticket() {
        let key = SecretKey::from_bytes(&[7u8; 32]);
        let addr = EndpointAddr::new(key.public());
        let code = encode_room_ticket("Survival Coop", addr.clone()).expect("encode ok");
        assert!(code.starts_with(ROOM_CODE_PREFIX));

        let decoded = decode_room_ticket(&code).expect("decode ok");
        assert_eq!(decoded.v, 1);
        assert_eq!(decoded.name, "Survival Coop");
        assert_eq!(decoded.addr.id, addr.id);
    }

    #[test]
    fn rejects_bad_prefix() {
        assert!(decode_room_ticket("CFG1_abc").is_err());
    }
}
