pub mod elyby;
pub mod microsoft;
pub mod offline;
pub mod skins;

use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AuthProfile {
    pub username: String,
    pub uuid: String,
    pub access_token: String,
    pub user_type: String,
    pub is_offline: bool,
}
