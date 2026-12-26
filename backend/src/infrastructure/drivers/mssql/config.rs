//! `ConnectConfig` → configuración de tiberius: servidor (o instancia con nombre), usuario, cifrado.

use tiberius::{AuthMethod, Config, EncryptionLevel};

use crate::modules::shared::errors::AppError;
use crate::modules::shared::ports::ConnectConfig;
use crate::modules::shared::i18n::{t, Text};

pub const DEFAULT_PORT: u16 = 1433;
const DEFAULT_USER: &str = "sa";

fn unsupported(what: impl Into<Text>) -> AppError {
    AppError::new(what).with_code("UNSUPPORTED")
}

/// Base por defecto: la del formulario o, si está vacía, la que el servidor asigne al usuario (normalmente `master`).
pub fn default_database(cfg: &ConnectConfig) -> String {
    cfg.database.clone()
}

/// Instancia con nombre (`SQLEXPRESS`): se resuelve con SQL Browser (UDP 1434), que no pasa por un túnel SSH.
pub fn instance(cfg: &ConnectConfig) -> Option<&str> {
    if cfg.dial.is_some() { None } else { cfg.param_str("opt.instance") }
}

fn flag(cfg: &ConnectConfig, key: &str) -> bool {
    cfg.params.get(key).and_then(serde_json::Value::as_bool).unwrap_or(false)
}

pub fn config(cfg: &ConnectConfig, database: &str) -> Result<Config, AppError> {
    let mut c = Config::new();
    match cfg.dial {
        // Por el túnel: al puerto local. El certificado se sigue verificando con el nombre del servidor real.
        Some(dial) => {
            c.host(dial.ip());
            c.port(dial.port());
            if !cfg.host.is_empty() {
                c.hostname_in_certificate(&cfg.host);
            }
        }
        None => {
            c.host(if cfg.host.is_empty() { "localhost" } else { &cfg.host });
            match instance(cfg) {
                // Sin puerto: con uno puesto, tiberius le preguntaría a él (y no al 1434) dónde está la instancia.
                Some(name) => c.instance_name(name),
                None => c.port(if cfg.port == 0 { DEFAULT_PORT } else { cfg.port }),
            }
        }
    }
    if !database.is_empty() {
        c.database(database);
    }
    c.application_name(cfg.param_str("opt.applicationName").unwrap_or("NodiDB"));
    // Intención «solo lectura»: el grupo de disponibilidad la manda a una réplica secundaria.
    c.readonly(cfg.param_str("opt.applicationIntent") == Some("ReadOnly"));
    c.encryption(match cfg.param_str("opt.encrypt").unwrap_or("mandatory") {
        "optional" => EncryptionLevel::On,
        // Sin TLS ni para el inicio de sesión (servidores locales sin certificado).
        "disabled" => EncryptionLevel::NotSupported,
        "strict" => EncryptionLevel::Strict,
        _ => EncryptionLevel::Required,
    });
    if flag(cfg, "opt.trustServerCertificate") {
        c.trust_cert();
    } else if !cfg.ssl.ca_path.is_empty() {
        c.trust_cert_ca(&cfg.ssl.ca_path);
    }
    c.authentication(auth(cfg)?);
    Ok(c)
}

fn auth(cfg: &ConnectConfig) -> Result<AuthMethod, AppError> {
    let password = cfg.secrets.get("password").cloned().unwrap_or_default();
    match cfg.auth_method.as_str() {
        "" | "password" => Ok(AuthMethod::sql_server(if cfg.user.is_empty() { DEFAULT_USER } else { &cfg.user }, password)),
        #[cfg(windows)]
        "ntlm" => {
            if cfg.user.is_empty() {
                return Err(AppError::new(t!("driver.enterTheWindowsUser")).with_code("VALIDATION"));
            }
            let user = match cfg.param_str("auth.domain") {
                Some(domain) if !cfg.user.contains('\\') => format!("{domain}\\{}", cfg.user),
                _ => cfg.user.clone(),
            };
            Ok(AuthMethod::windows(user, password))
        }
        #[cfg(not(windows))]
        "ntlm" => Err(unsupported(t!("driver.windowsAuthenticationNtlmOnlyWorksFrom"))),
        other => Err(unsupported(t!("driver.theAuthenticationMethodIsntAvailableFor", other = other))),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn la_instancia_se_pregunta_a_sql_browser() {
        let mut cfg = ConnectConfig { engine: "mssql".into(), host: "db".into(), port: 1433, ..Default::default() };
        assert_eq!(config(&cfg, "").unwrap().get_addr(), "db:1433");
        cfg.params.insert("opt.instance".into(), serde_json::json!("SQLEXPRESS"));
        assert_eq!(config(&cfg, "").unwrap().get_addr(), "db:1434");
    }
}
