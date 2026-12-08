use crate::auth::AuthProfile;
use crate::error::{LaikaError, LaikaResult};
use uuid::Uuid;

pub fn validate_offline_username(username: &str) -> LaikaResult<()> {
    let trimmed = username.trim();
    if trimmed.len() < 3 || trimmed.len() > 16 {
        return Err(LaikaError::Validation(
            "El nombre de usuario debe tener entre 3 y 16 caracteres".to_string(),
        ));
    }
    if !trimmed
        .chars()
        .all(|c| c.is_ascii_alphanumeric() || c == '_')
    {
        return Err(LaikaError::Validation(
            "El nombre de usuario solo puede contener letras, números y guion bajo (_)".to_string(),
        ));
    }
    Ok(())
}

pub fn create_offline_profile(username: &str) -> LaikaResult<AuthProfile> {
    let trimmed = username.trim();
    validate_offline_username(trimmed)?;
    let seed = format!("OfflinePlayer:{trimmed}");
    let id = Uuid::new_v3(&Uuid::nil(), seed.as_bytes());

    Ok(AuthProfile {
        username: trimmed.to_string(),
        uuid: id.simple().to_string(),
        access_token: "0".to_string(),
        user_type: "legacy".to_string(),
        is_offline: true,
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn offline_uuid_is_deterministic() {
        let p1 = create_offline_profile("Laika_01").expect("valid");
        let p2 = create_offline_profile("Laika_01").expect("valid");
        assert_eq!(p1.uuid, p2.uuid);
        assert_eq!(p1.access_token, "0");
        assert_eq!(p1.user_type, "legacy");
    }

    #[test]
    fn rejects_invalid_username() {
        assert!(create_offline_profile("ab").is_err());
        assert!(create_offline_profile("bad name!").is_err());
    }
}
