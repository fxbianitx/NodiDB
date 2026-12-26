//! Autenticación en el servidor SSH: clave privada (con frase opcional), contraseña o agente (ssh-agent,
//! y en Windows el agente de OpenSSH o Pageant).

use std::collections::HashMap;
use std::sync::Arc;

use russh::client::{AuthResult, Handle};
use russh::keys::{load_secret_key, Error as KeyError, PrivateKeyWithHashAlg};

use super::host_keys::HostKeyCheck;
use super::ssh_error;
use crate::modules::shared::errors::AppError;
use crate::modules::shared::ports::SshSettings;
use crate::modules::shared::i18n::t;

type Session = Handle<HostKeyCheck>;

pub async fn authenticate(session: &mut Session, ssh: &SshSettings, secrets: &HashMap<String, String>) -> Result<(), AppError> {
    let user = ssh.user.as_str();
    let ok = match ssh.auth_method.as_str() {
        "password" => {
            let password = secrets
                .get("sshPassword")
                .filter(|p| !p.is_empty())
                .ok_or_else(|| ssh_error(t!("ssh.theSshPasswordIsMissing")))?;
            success(session.authenticate_password(user, password).await.map_err(protocol)?)
        }
        "agent" => with_agent(session, user).await?,
        // Por defecto, clave privada.
        _ => {
            let key = load_key(&ssh.key_path, secrets.get("sshPassphrase").map(String::as_str))?;
            let hash = session.best_supported_rsa_hash().await.map_err(protocol)?.flatten();
            success(session.authenticate_publickey(user, PrivateKeyWithHashAlg::new(Arc::new(key), hash)).await.map_err(protocol)?)
        }
    };
    if ok {
        Ok(())
    } else {
        let check = match ssh.auth_method.as_str() {
            "password" => t!("ssh.thePassword"),
            "agent" => t!("ssh.thatTheAgentHasAKey"),
            _ => t!("ssh.thatThePrivateKeyIsAuthorized"),
        };
        Err(ssh_error(t!("ssh.theSshServerDeniedAccessTo", user = user, check = check)))
    }
}

fn success(result: AuthResult) -> bool {
    matches!(result, AuthResult::Success)
}

fn protocol(e: russh::Error) -> AppError {
    ssh_error(t!("ssh.sshErrorDuringAuthentication", e = e))
}

/// `~/…` → carpeta del usuario.
pub fn expand_home(path: &str) -> std::path::PathBuf {
    match (path.strip_prefix("~/").or_else(|| path.strip_prefix("~\\")), std::env::home_dir()) {
        (Some(rest), Some(home)) => home.join(rest),
        _ => path.into(),
    }
}

fn load_key(path: &str, passphrase: Option<&str>) -> Result<russh::keys::PrivateKey, AppError> {
    if path.is_empty() {
        return Err(ssh_error(t!("ssh.chooseTheSshPrivateKeyFile")));
    }
    let file = expand_home(path);
    load_secret_key(&file, passphrase.filter(|p| !p.is_empty())).map_err(|e| match e {
        KeyError::KeyIsEncrypted => ssh_error(t!("ssh.thePrivateKeyIsProtectedWith")),
        KeyError::IO(io) => ssh_error(t!("ssh.couldntReadThePrivateKey", file = file.display(), io = io)),
        other => ssh_error(t!("ssh.couldntUseThePrivateKeyIf", file = file.display(), other = other)),
    })
}

/// Prueba una a una las claves del agente hasta que el servidor acepte alguna.
async fn with_agent(session: &mut Session, user: &str) -> Result<bool, AppError> {
    #[cfg(unix)]
    let mut agent = russh::keys::agent::client::AgentClient::connect_env().await.map_err(|_| {
        ssh_error(t!("ssh.couldntFindTheSshAgentSsh"))
    })?;
    #[cfg(windows)]
    let mut agent = match russh::keys::agent::client::AgentClient::connect_named_pipe(r"\\.\pipe\openssh-ssh-agent").await {
        Ok(a) => a.dynamic(),
        Err(_) => russh::keys::agent::client::AgentClient::connect_pageant()
            .await
            .map_err(|_| ssh_error(t!("ssh.couldntFindTheOpenSSHAgentOr")))?
            .dynamic(),
    };
    let identities = agent
        .request_identities()
        .await
        .map_err(|e| ssh_error(t!("ssh.theSshAgentDidntRespond", e = e)))?;
    if identities.is_empty() {
        return Err(ssh_error(t!("ssh.theSshAgentHasNoKeys")));
    }
    let hash = session.best_supported_rsa_hash().await.map_err(protocol)?.flatten();
    for identity in identities {
        let russh::keys::agent::AgentIdentity::PublicKey { key, .. } = identity else { continue };
        if let Ok(result) = session.authenticate_publickey_with(user, key, hash, &mut agent).await {
            if success(result) {
                return Ok(true);
            }
        }
    }
    Ok(false)
}
