//! Verificación de la huella del servidor SSH (como `StrictHostKeyChecking=accept-new` de OpenSSH):
//! - Si está en `~/.ssh/known_hosts` o en el `known_hosts` propio de NodiDB y coincide, se acepta.
//! - Si allí figura con OTRA clave, se rechaza: puede ser un ataque (o el servidor se reinstaló).
//! - Si no figura en ninguno, se acepta y se apunta en el de NodiDB (nunca se toca el del usuario).

use crate::modules::shared::i18n::tr;

use std::path::{Path, PathBuf};
use std::sync::{Arc, Mutex};

use russh::client::Handler;
use russh::keys::known_hosts::{check_known_hosts_path, learn_known_hosts_path};
use russh::keys::{Error as KeyError, PublicKey, PublicKeyOrCertificate};

/// Resultado de comparar la clave con un archivo `known_hosts`.
enum Known {
    Match,
    Unknown,
    Changed(usize),
}

fn check(path: &Path, host: &str, port: u16, key: &PublicKey) -> Known {
    match check_known_hosts_path(host, port, key, path) {
        Ok(true) => Known::Match,
        Err(KeyError::KeyChanged { line }) => Known::Changed(line),
        // Sin archivo, ilegible o sin esa entrada: como si no se conociera.
        _ => Known::Unknown,
    }
}

/// `Handler` de russh: solo decide si se confía en el servidor. Si lo rechaza, deja el motivo en `rejected`.
pub struct HostKeyCheck {
    pub host: String,
    pub port: u16,
    pub app_known_hosts: PathBuf,
    pub rejected: Arc<Mutex<Option<String>>>,
}

impl HostKeyCheck {
    fn reject(&self, reason: String) -> bool {
        *self.rejected.lock().unwrap_or_else(|e| e.into_inner()) = Some(reason);
        false
    }

    fn verify(&self, key: &PublicKey) -> bool {
        let user_file = std::env::home_dir().map(|h| h.join(".ssh").join("known_hosts"));
        for path in user_file.iter().chain(std::iter::once(&self.app_known_hosts)) {
            match check(path, &self.host, self.port, key) {
                Known::Match => return true,
                Known::Changed(line) => {
                    return self.reject(tr!("ssh.theFingerprintOfTheSshServer", host = self.host, path = path.display(), line = line))
                }
                Known::Unknown => {}
            }
        }
        if let Some(dir) = self.app_known_hosts.parent() {
            let _ = std::fs::create_dir_all(dir);
        }
        // Si no se puede apuntar, se conecta igual: la próxima vez se volverá a aceptar como nueva.
        let _ = learn_known_hosts_path(&self.host, self.port, key, &self.app_known_hosts);
        true
    }
}

impl Handler for HostKeyCheck {
    type Error = russh::Error;

    async fn check_server_key(&mut self, server: &PublicKeyOrCertificate) -> Result<bool, Self::Error> {
        Ok(match server {
            PublicKeyOrCertificate::PublicKey { key, .. } => self.verify(key),
            PublicKeyOrCertificate::Certificate(cert) => self.verify(&PublicKey::new(cert.public_key().clone(), "")),
        })
    }
}
