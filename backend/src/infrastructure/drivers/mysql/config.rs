//! `ConnectConfig` → opciones de mysql_async (servidor, usuario, TLS y ajustes de sesión).

use std::path::PathBuf;

use mysql_async::{OptsBuilder, PoolConstraints, PoolOpts, SslOpts};

use crate::modules::shared::errors::AppError;
use crate::modules::shared::ports::ConnectConfig;
use crate::modules::shared::i18n::{t, Text};

pub const DEFAULT_PORT: u16 = 3306;
/// Conexiones simultáneas por base (explorador + consultas en paralelo).
const POOL_SIZE: usize = 4;

fn unsupported(what: impl Into<Text>) -> AppError {
    AppError::new(what).with_code("UNSUPPORTED")
}

/// Sabor del servidor: cambia el nombre de algunas variables (tiempo máximo de consulta).
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Flavor {
    MySql,
    MariaDb,
    /// TiDB no tiene transacciones READ ONLY de verdad (las rechaza o, con `noop`, las ignora): ver `lock`.
    TiDb,
}

impl Flavor {
    pub fn of(cfg: &ConnectConfig) -> Self {
        match cfg.engine.as_str() {
            "mariadb" => Flavor::MariaDb,
            "tidb" => Flavor::TiDb,
            _ => Flavor::MySql,
        }
    }

    /// Límite de tiempo de la sesión. MySQL/TiDB: solo SELECT, en ms. MariaDB: todas, en segundos.
    pub fn timeout_sql(self, seconds: u64) -> String {
        match self {
            Flavor::MySql | Flavor::TiDb => format!("SET SESSION max_execution_time = {}", seconds * 1000),
            Flavor::MariaDb => format!("SET SESSION max_statement_time = {seconds}"),
        }
    }

    /// Transacción de solo lectura. En TiDB, la de «lectura en el pasado» (`AS OF TIMESTAMP NOW(6)`, que ve los
    /// datos actuales) es la única que rechaza de verdad INSERT/UPDATE/DELETE (también dentro de EXPLAIN ANALYZE).
    pub fn read_only_tx(self) -> &'static str {
        match self {
            Flavor::TiDb => "START TRANSACTION READ ONLY AS OF TIMESTAMP NOW(6)",
            _ => "START TRANSACTION READ ONLY",
        }
    }
}

/// Base por defecto: la del formulario (puede estar vacía: MySQL permite conectar sin base).
pub fn default_database(cfg: &ConnectConfig) -> String {
    cfg.database.clone()
}

/// ¿Cifrar la conexión? `preferred` se resuelve al abrir: se intenta con TLS y, si el servidor no lo
/// admite, sin él (como el cliente `mysql`).
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Tls {
    Off,
    On,
}

pub fn initial_tls(cfg: &ConnectConfig) -> Tls {
    if cfg.ssl.mode == "disabled" { Tls::Off } else { Tls::On }
}

pub fn opts(cfg: &ConnectConfig, database: &str, tls: Tls) -> Result<OptsBuilder, AppError> {
    let (host, port) = match cfg.dial {
        // Por el túnel: al puerto local. TLS sigue verificando el nombre del servidor real (ver `ssl_opts`).
        Some(dial) => (dial.ip().to_string(), dial.port()),
        None => (if cfg.host.is_empty() { "localhost".into() } else { cfg.host.clone() }, if cfg.port == 0 { DEFAULT_PORT } else { cfg.port }),
    };
    let mut b = OptsBuilder::default()
        .ip_or_hostname(host)
        .tcp_port(port)
        .user(Some(if cfg.user.is_empty() { "root" } else { &cfg.user }))
        .db_name((!database.is_empty()).then(|| database.to_string()))
        .pool_opts(
            PoolOpts::default()
                .with_constraints(PoolConstraints::new(0, POOL_SIZE).expect("0 <= POOL_SIZE"))
                // Al devolver una conexión al pool se reinicia la sesión; `setup` vuelve a aplicar los ajustes.
                .with_reset_connection(true),
        )
        .setup(session_setup(cfg)?);

    match cfg.auth_method.as_str() {
        "" | "password" | "ed25519" => {}
        "cleartext" => b = b.enable_cleartext_plugin(true),
        "unix-socket" if cfg.dial.is_some() => {
            return Err(unsupported(t!("driver.localSocketAuthenticationDoesntWorkThrough")))
        }
        "unix-socket" => {
            // Autenticación unix_socket de MariaDB: el usuario del sistema, por el socket local.
            b = b.socket(Some(cfg.param_str("opt.socketPath").unwrap_or("/tmp/mysql.sock")));
        }
        other => {
            return Err(unsupported(t!("driver.theAuthenticationMethodIsntAvailableFor2", other = other)))
        }
    }
    if let Some(pw) = cfg.secrets.get("password").filter(|p| !p.is_empty()) {
        b = b.pass(Some(pw.clone()));
    }
    if cfg.dial.is_some() {
        // Si no, al ver 127.0.0.1 mysql_async se pasaría al socket de un MySQL local, saltándose el túnel.
        b = b.prefer_socket(false);
    } else if let Some(socket) = cfg.param_str("opt.socketPath") {
        b = b.socket(Some(socket)).prefer_socket(true);
    }
    if tls == Tls::On {
        b = b.ssl_opts(ssl_opts(cfg)?);
    }
    Ok(b)
}

/// Ajustes que se aplican a cada conexión (también tras reiniciarla al volver al pool).
fn session_setup(cfg: &ConnectConfig) -> Result<Vec<String>, AppError> {
    let mut setup = Vec::new();
    if let Some(charset) = cfg.param_str("opt.charset") {
        if !charset.chars().all(|c| c.is_ascii_alphanumeric() || c == '_') {
            return Err(AppError::new(t!("driver.invalidCharacterSet", charset = charset)).with_code("VALIDATION"));
        }
        setup.push(format!("SET NAMES {charset}"));
    }
    if let Some(tz) = cfg.param_str("opt.timezone").filter(|t| *t != "local") {
        setup.push(format!("SET time_zone = {}", super::catalog::literal(tz)));
    }
    // Solo lectura real: lo impone el servidor (las escrituras fallan con el error 1792). TiDB la rechaza
    // (solo «noop»): allí el candado es el de `lock` en cada sentencia.
    if cfg.read_only && Flavor::of(cfg) != Flavor::TiDb {
        setup.push("SET SESSION TRANSACTION READ ONLY".into());
    }
    Ok(setup)
}

/// `required`: cifra sin verificar. `verify_ca`: verifica la autoridad. `verify_identity`: también el host.
fn ssl_opts(cfg: &ConnectConfig) -> Result<SslOpts, AppError> {
    let mut o = SslOpts::default();
    match cfg.ssl.mode.as_str() {
        "verify_identity" => {}
        "verify_ca" => o = o.with_danger_skip_domain_validation(true),
        _ => o = o.with_danger_accept_invalid_certs(true).with_danger_skip_domain_validation(true),
    }
    if !cfg.ssl.reject_unauthorized {
        o = o.with_danger_accept_invalid_certs(true);
    }
    if cfg.dial.is_some() {
        let host = if cfg.host.is_empty() { "localhost" } else { &cfg.host };
        o = o.with_danger_tls_hostname_override(Some(host.to_string()));
    }
    if !cfg.ssl.ca_path.is_empty() {
        o = o.with_root_certs(vec![PathBuf::from(&cfg.ssl.ca_path).into()]);
    }
    if !cfg.ssl.cert_path.is_empty() || !cfg.ssl.key_path.is_empty() {
        return Err(AppError::new(t!("driver.clientCertificatesArentAvailableForMySQL")).with_code("SSL"));
    }
    Ok(o)
}
