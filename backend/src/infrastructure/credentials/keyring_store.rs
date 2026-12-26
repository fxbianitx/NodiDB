//! Secretos en el llavero del sistema: Keychain (macOS), Credential Manager (Windows), Secret Service (Linux).
//! Cada secreto es una entrada con servicio `dev.nodidb.app` y cuenta `<id de conexión>/<nombre>`.

use keyring::Entry;

use crate::modules::shared::errors::AppError;
use crate::modules::shared::ports::CredentialStore;
use crate::modules::shared::i18n::t;

const SERVICE: &str = "dev.nodidb.app";

pub struct KeyringStore;

fn entry(connection_id: &str, name: &str) -> Result<Entry, AppError> {
    Entry::new(SERVICE, &format!("{connection_id}/{name}")).map_err(keyring_error)
}

fn keyring_error(e: keyring::Error) -> AppError {
    AppError::new(t!("app.couldntUseTheSystemKeychain", e = e)).with_code("KEYRING")
}

impl CredentialStore for KeyringStore {
    fn set(&self, connection_id: &str, name: &str, value: &str) -> Result<(), AppError> {
        entry(connection_id, name)?.set_password(value).map_err(keyring_error)
    }

    fn get(&self, connection_id: &str, name: &str) -> Result<Option<String>, AppError> {
        match entry(connection_id, name)?.get_password() {
            Ok(v) => Ok(Some(v)),
            Err(keyring::Error::NoEntry) => Ok(None),
            Err(e) => Err(keyring_error(e)),
        }
    }

    fn delete(&self, connection_id: &str, name: &str) -> Result<(), AppError> {
        match entry(connection_id, name)?.delete_credential() {
            Ok(()) | Err(keyring::Error::NoEntry) => Ok(()),
            Err(e) => Err(keyring_error(e)),
        }
    }
}
