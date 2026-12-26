//! Convierte los campos guardados de una conexión (más sus secretos) en un `ConnectConfig` para el driver.

use std::collections::HashMap;

use serde_json::{Map, Value};

use crate::modules::shared::ports::{ConnectConfig, SshSettings, SslSettings};

fn s(map: &Map<String, Value>, key: &str) -> String {
    map.get(key).and_then(Value::as_str).unwrap_or("").trim().to_string()
}

fn n(map: &Map<String, Value>, key: &str) -> u64 {
    map.get(key).and_then(|v| v.as_u64().or_else(|| v.as_str().and_then(|s| s.trim().parse().ok()))).unwrap_or(0)
}

fn b(map: &Map<String, Value>, key: &str) -> bool {
    map.get(key).and_then(Value::as_bool).unwrap_or(false)
}

/// Tiempo máximo cuando la conexión no pone el suyo (0). En el editor manda entonces el de Ajustes, que llega con
/// cada consulta; este vale para el visor de tabla, la edición y los agentes de IA.
const DEFAULT_QUERY_TIMEOUT_SEC: u64 = 60;

pub fn query_timeout_sec(fields: &Map<String, Value>) -> u64 {
    match n(fields, "queryTimeoutSec") {
        0 => DEFAULT_QUERY_TIMEOUT_SEC,
        secs => secs,
    }
}

/// `fields`: el JSON de la conexión o del borrador (host, port, ssl, ssh…).
pub fn connect_config(engine: &str, fields: &Map<String, Value>, secrets: HashMap<String, String>) -> ConnectConfig {
    let empty = Map::new();
    let ssl = fields.get("ssl").and_then(Value::as_object).unwrap_or(&empty);
    let ssh = fields.get("ssh").and_then(Value::as_object).unwrap_or(&empty);
    ConnectConfig {
        engine: engine.to_string(),
        host: s(fields, "host"),
        port: n(fields, "port").min(u16::MAX as u64) as u16,
        database: s(fields, "database"),
        user: s(fields, "user"),
        file_path: s(fields, "filePath"),
        auth_method: s(fields, "authMethod"),
        params: fields.get("params").and_then(Value::as_object).cloned().unwrap_or_default(),
        secrets,
        ssl: SslSettings {
            mode: s(ssl, "mode"),
            ca_path: s(ssl, "caPath"),
            cert_path: s(ssl, "certPath"),
            key_path: s(ssl, "keyPath"),
            reject_unauthorized: ssl.get("rejectUnauthorized").and_then(Value::as_bool).unwrap_or(true),
        },
        ssh: SshSettings {
            enabled: b(ssh, "enabled"),
            host: s(ssh, "host"),
            port: n(ssh, "port").min(u16::MAX as u64) as u16,
            user: s(ssh, "user"),
            auth_method: s(ssh, "authMethod"),
            key_path: s(ssh, "keyPath"),
        },
        dial: None,
        read_only: b(fields, "readOnly"),
        connect_timeout_sec: n(fields, "connectTimeoutSec"),
        query_timeout_sec: query_timeout_sec(fields),
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn sin_tiempo_propio_se_usa_el_de_por_defecto() {
        for (value, expected) in [(json!({}), 60), (json!({ "queryTimeoutSec": 0 }), 60), (json!({ "queryTimeoutSec": 5 }), 5)] {
            assert_eq!(query_timeout_sec(value.as_object().unwrap()), expected);
        }
    }
}
