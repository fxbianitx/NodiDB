//! `ConnectConfig` → configuración de tokio-postgres y TLS.

use std::time::Duration;

use native_tls::{Certificate, Identity, TlsConnector};
use postgres_native_tls::MakeTlsConnector;
use tokio_postgres::config::SslMode;

use super::client_key;
use crate::modules::shared::errors::AppError;
use crate::modules::shared::ports::ConnectConfig;
use crate::modules::shared::i18n::{t, Text};

pub const DEFAULT_PORT: u16 = 5432;

fn unsupported(what: impl Into<Text>) -> AppError {
    AppError::new(what).with_code("UNSUPPORTED")
}

/// Base por defecto: la del formulario o, si está vacía, la del usuario (como psql).
pub fn default_database(cfg: &ConnectConfig) -> String {
    if !cfg.database.is_empty() {
        cfg.database.clone()
    } else if !cfg.user.is_empty() {
        cfg.user.clone()
    } else {
        "postgres".into()
    }
}

enum Auth {
    Password,
    PgPass,
    ClientCert,
}

/// Entrar con certificado exige los dos archivos y una conexión cifrada: sin cifrar, el certificado no se envía.
fn check_client_cert(cfg: &ConnectConfig) -> Result<(), AppError> {
    if cfg.ssl.cert_path.is_empty() || cfg.ssl.key_path.is_empty() {
        return Err(AppError::new(t!("driver.clientCertificateNeedsBothFiles")).with_code("VALIDATION"));
    }
    if cfg.ssl.mode == "disable" {
        return Err(AppError::new(t!("driver.clientCertificateNeedsEncryption")).with_code("VALIDATION"));
    }
    Ok(())
}

/// En `options`, los espacios separan parámetros y la barra invertida los escapa.
fn escape_option(value: &str) -> String {
    value.replace('\\', "\\\\").replace(' ', "\\ ")
}

pub fn pg_config(cfg: &ConnectConfig, database: &str) -> Result<tokio_postgres::Config, AppError> {
    let auth = match cfg.auth_method.as_str() {
        "" | "password" => Auth::Password,
        "pgpass" => Auth::PgPass,
        "client-cert" => {
            check_client_cert(cfg)?;
            Auth::ClientCert
        }
        other => {
            return Err(unsupported(t!("driver.theAuthenticationMethodIsntAvailableFor3", other = other)))
        }
    };
    let host = if cfg.host.is_empty() { "localhost" } else { &cfg.host };
    let port = if cfg.port == 0 { DEFAULT_PORT } else { cfg.port };
    let user = if cfg.user.is_empty() { "postgres" } else { &cfg.user };
    let dbname = if database.is_empty() { default_database(cfg) } else { database.to_string() };
    let mut c = tokio_postgres::Config::new();
    c.host(host);
    // Por el túnel: se conecta al puerto local, pero TLS y `.pgpass` siguen usando el servidor real.
    // (`port` y `hostaddr` se acumulan en listas: uno de cada.)
    match cfg.dial {
        Some(dial) => {
            c.hostaddr(dial.ip());
            c.port(dial.port());
        }
        None => {
            c.port(port);
        }
    }
    c.user(user);
    match auth {
        Auth::PgPass => {
            c.password(super::pgpass::lookup(host, port, &dbname, user)?);
        }
        Auth::Password => {
            if let Some(pw) = cfg.secrets.get("password").filter(|p| !p.is_empty()) {
                c.password(pw);
            }
        }
        // El certificado va en la conexión cifrada (ver `tls`).
        Auth::ClientCert => {}
    }
    c.dbname(&dbname);
    // Una conexión en uso cuya red desapareció se da por muerta en un minuto, no en dos horas.
    c.keepalives_idle(Duration::from_secs(30)).keepalives_interval(Duration::from_secs(10)).keepalives_retries(3);
    c.application_name(cfg.param_str("opt.applicationName").unwrap_or("NodiDB"));
    c.connect_timeout(Duration::from_secs(if cfg.connect_timeout_sec == 0 { 10 } else { cfg.connect_timeout_sec }));

    // Parámetros de sesión al conectar. Solo lectura real: lo impone el servidor, no solo la interfaz.
    let mut options = Vec::new();
    if cfg.read_only {
        options.push("-c default_transaction_read_only=on".to_string());
    }
    if let Some(path) = cfg.param_str("opt.searchPath") {
        options.push(format!("-c search_path={}", escape_option(path)));
    }
    // CockroachDB Cloud: qué cluster es, si el servidor no lo sabe por el nombre del host.
    if let Some(cluster) = cfg.param_str("opt.cluster") {
        options.push(format!("--cluster={}", escape_option(cluster)));
    }
    if !options.is_empty() {
        c.options(&options.join(" "));
    }
    c.ssl_mode(match cfg.ssl.mode.as_str() {
        "disable" => SslMode::Disable,
        "" | "prefer" | "allow" => SslMode::Prefer,
        _ => SslMode::Require,
    });
    Ok(c)
}

/// TLS según el modo: `require`/`prefer` cifran sin verificar; `verify-ca` verifica la autoridad;
/// `verify-full`, también el nombre del host.
pub fn tls(cfg: &ConnectConfig) -> Result<MakeTlsConnector, AppError> {
    let mut b = TlsConnector::builder();
    match cfg.ssl.mode.as_str() {
        "verify-full" => {}
        "verify-ca" => {
            b.danger_accept_invalid_hostnames(true);
        }
        _ => {
            b.danger_accept_invalid_certs(true).danger_accept_invalid_hostnames(true);
        }
    }
    if !cfg.ssl.reject_unauthorized {
        b.danger_accept_invalid_certs(true);
    }
    let read = |path: &str| std::fs::read(path).map_err(|e| AppError::new(t!("driver.couldntRead", path = path, e = e)).with_code("SSL"));
    if !cfg.ssl.ca_path.is_empty() {
        let ca = Certificate::from_pem(&read(&cfg.ssl.ca_path)?).map_err(|e| AppError::new(t!("driver.invalidAuthorityCertificate", e = e)).with_code("SSL"))?;
        b.add_root_certificate(ca);
    }
    if !cfg.ssl.cert_path.is_empty() && !cfg.ssl.key_path.is_empty() {
        let id = Identity::from_pkcs8(&read(&cfg.ssl.cert_path)?, &client_key::to_pkcs8(read(&cfg.ssl.key_path)?))
            .map_err(|e| AppError::new(t!("driver.invalidClientCertificatePemWithA", e = e)).with_code("SSL"))?;
        b.identity(id);
    }
    let connector = b.build().map_err(|e| AppError::new(t!("driver.couldntSetUpTls", e = e)).with_code("SSL"))?;
    Ok(MakeTlsConnector::new(connector))
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::modules::shared::ports::SslSettings;
    use serde_json::json;

    fn cockroach() -> ConnectConfig {
        ConnectConfig { engine: "cockroachdb".into(), host: "db".into(), user: "root".into(), ..Default::default() }
    }

    #[test]
    fn el_cluster_de_cockroach_va_en_las_opciones() {
        let mut cfg = ConnectConfig { read_only: true, ..cockroach() };
        assert_eq!(pg_config(&cfg, "").unwrap().get_options(), Some("-c default_transaction_read_only=on"));
        cfg.params = serde_json::from_value(json!({ "opt.cluster": " mi-cluster-1234 " })).unwrap();
        assert_eq!(pg_config(&cfg, "").unwrap().get_options(), Some("-c default_transaction_read_only=on --cluster=mi-cluster-1234"));
        // Un espacio no puede colar otra opción.
        cfg.params = serde_json::from_value(json!({ "opt.cluster": "a -c x=y" })).unwrap();
        assert!(pg_config(&cfg, "").unwrap().get_options().unwrap().ends_with("--cluster=a\\ -c\\ x=y"));
    }

    #[test]
    fn entrar_con_certificado_pide_los_archivos_y_cifrado() {
        let mut cfg = ConnectConfig { auth_method: "client-cert".into(), ..cockroach() };
        assert_eq!(pg_config(&cfg, "").err().unwrap().code.as_deref(), Some("VALIDATION"));
        cfg.ssl = SslSettings { mode: "disable".into(), cert_path: "c.crt".into(), key_path: "c.key".into(), ..Default::default() };
        assert_eq!(pg_config(&cfg, "").err().unwrap().code.as_deref(), Some("VALIDATION"));
        cfg.ssl.mode = "verify-full".into();
        // Una contraseña guardada de antes no se envía.
        cfg.secrets.insert("password".into(), "vieja".into());
        assert_eq!(pg_config(&cfg, "").unwrap().get_password(), None);
    }
}
