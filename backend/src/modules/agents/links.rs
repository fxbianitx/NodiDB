//! Enlaces `nodidb://`: abren una tabla filtrada o el editor con un SQL, nunca ejecutan nada por sí solos.
//!
//! - `nodidb://open?connection=Tienda&schema=public&table=usuarios&filter=activo%20%3D%20true&filter=edad%20%3E%3D%2018`
//! - `nodidb://query?connection=Tienda&sql=SELECT%20…`
//!
//! `connection` es el nombre o el id. `filter` se repite y se escribe «columna operador valor»
//! (`edad >= 18`, `nombre LIKE %ana%`, `id IN 1,2,3`, `baja IS NULL`, `fecha BETWEEN 2024-01-01 AND 2024-12-31`).
//! También se entiende como en SQL: `id IN (1, 2)`, `estado = 'baja'` y varias condiciones unidas con `AND`.

use url::Url;

use super::dtos::{OpenFilter, OpenRequest, FILTER_OPERATORS};
use crate::modules::shared::errors::AppError;
use crate::modules::shared::ports::ConnectionRepository;
use crate::modules::shared::i18n::{t, Text};

pub const SCHEME: &str = "nodidb";

#[derive(Debug, Clone, PartialEq)]
pub enum Link {
    Table { connection: String, database: Option<String>, schema: Option<String>, table: String, filters: Vec<OpenFilter> },
    Query { connection: String, database: Option<String>, sql: String },
}

fn invalid(message: impl Into<Text>) -> AppError {
    AppError::new(message).with_code("VALIDATION")
}

/// Lee un enlace `nodidb://…`.
pub fn parse_link(raw: &str) -> Result<Link, AppError> {
    let url = Url::parse(raw).map_err(|_| invalid(t!("agents.invalidLink", raw = raw)))?;
    if url.scheme() != SCHEME {
        return Err(invalid(t!("agents.theLinkIsntFromNodiDB", raw = raw)));
    }
    // `nodidb://open?…` → host «open»; `nodidb:open?…` → ruta «open».
    let action = url.host_str().map(str::to_string).unwrap_or_else(|| url.path().trim_matches('/').to_string());
    let pairs: Vec<(String, String)> = url.query_pairs().map(|(k, v)| (k.into_owned(), v.into_owned())).collect();
    let get = |k: &str| pairs.iter().find(|(key, _)| key == k).map(|(_, v)| v.trim().to_string()).filter(|v| !v.is_empty());
    let connection = get("connection").ok_or_else(|| invalid(t!("agents.theLinkDoesntSpecifyTheConnection")))?;
    let database = get("database");
    match action.as_str() {
        "open" | "table" => {
            let table = get("table").ok_or_else(|| invalid(t!("agents.theLinkDoesntSpecifyTheTable")))?;
            let filters = pairs.iter().filter(|(k, _)| k == "filter").map(|(_, v)| parse_filters(v)).collect::<Result<Vec<_>, _>>()?.concat();
            Ok(Link::Table { connection, database, schema: get("schema"), table, filters })
        }
        "query" => {
            let sql = pairs.iter().find(|(k, _)| k == "sql").map(|(_, v)| v.clone()).filter(|v| !v.trim().is_empty());
            Ok(Link::Query { connection, database, sql: sql.ok_or_else(|| invalid(t!("agents.theLinkHasNoSqlSql")))? })
        }
        other => Err(invalid(t!("agents.unknownLinkActionUseOpenOr", other = other))),
    }
}

/// Una o varias condiciones unidas con `AND`. Lo que sigue a un `AND` es otra condición solo si lo parece
/// (`columna operador …`): en `titulo = Tom AND Jerry` es parte del valor.
pub fn parse_filters(text: &str) -> Result<Vec<OpenFilter>, AppError> {
    let mut conditions: Vec<String> = Vec::new();
    // Un BETWEEN espera su propio AND.
    let mut between = false;
    for part in split_and(text) {
        let operator = split_condition(part).ok().map(|(_, op, _)| op);
        match conditions.last_mut() {
            Some(last) if between || operator.is_none() => {
                last.push_str(" AND ");
                last.push_str(part);
                between = false;
            }
            _ => {
                between = operator == Some("BETWEEN");
                conditions.push(part.to_string());
            }
        }
    }
    conditions.iter().map(|c| parse_filter(c)).collect()
}

/// Corta por cada ` AND ` que no esté entre comillas simples.
fn split_and(text: &str) -> Vec<&str> {
    let (mut parts, mut start, mut quoted, mut before) = (Vec::new(), 0, false, ' ');
    for (i, c) in text.char_indices() {
        if quoted {
            quoted = c != '\'';
        } else if c == '\'' {
            // El apóstrofo de «O'Brien» no abre comillas.
            quoted = !before.is_alphanumeric();
        } else if i >= start && text.get(i..i + 5).is_some_and(|w| w.eq_ignore_ascii_case(" and ")) {
            parts.push(text[start..i].trim());
            start = i + 5;
        }
        before = c;
    }
    parts.push(text[start..].trim());
    parts
}

/// «columna operador valor». La columna puede ir entre comillas dobles si tiene espacios.
fn split_condition(text: &str) -> Result<(String, &'static str, &str), AppError> {
    let text = text.trim();
    let (column, rest) = if let Some(quoted) = text.strip_prefix('"') {
        let end = quoted.find('"').ok_or_else(|| invalid(t!("agents.malformedFilter", text = text)))?;
        (quoted[..end].to_string(), quoted[end + 1..].trim_start())
    } else {
        let end = text.find(|c: char| c.is_whitespace() || "=<>!".contains(c)).unwrap_or(text.len());
        (text[..end].to_string(), text[end..].trim_start())
    };
    // Primero los operadores más largos («IS NOT NULL» antes que «IS NULL», «>=» antes que «>»).
    let mut ops: Vec<&'static str> = FILTER_OPERATORS.iter().copied().chain(["!="]).collect();
    ops.sort_by_key(|o| std::cmp::Reverse(o.len()));
    let op = ops
        .into_iter()
        .find(|op| {
            rest.get(..op.len()).is_some_and(|r| r.eq_ignore_ascii_case(op))
                && (!op.chars().all(|c| c.is_ascii_alphabetic() || c == ' ')
                    // «IN(1,2)», sin espacio, también vale.
                    || rest[op.len()..].chars().next().map_or(true, |c| c.is_whitespace() || c == '('))
        })
        .ok_or_else(|| invalid(t!("agents.filterWithoutAValidOperatorExample", text = text)))?;
    Ok((column, op, rest[op.len()..].trim()))
}

/// Una sola condición.
pub fn parse_filter(text: &str) -> Result<OpenFilter, AppError> {
    let (column, op, value) = split_condition(text)?;
    let (value, value2) = match op {
        "BETWEEN" => {
            let parts = split_and(value);
            let [from, to] = parts[..] else { return Err(invalid(t!("agents.betweenNeedsValueAndValue", text = text))) };
            (unquote(from), Some(unquote(to)))
        }
        "IN" | "NOT IN" => {
            let list = value.strip_prefix('(').and_then(|v| v.strip_suffix(')')).unwrap_or(value);
            let quoted = list.contains('\'');
            (if quoted { list.split(',').map(|v| unquote(v.trim())).collect::<Vec<_>>().join(",") } else { list.trim().to_string() }, None)
        }
        _ => (unquote(value), None),
    };
    OpenFilter { column, operator: op.to_string(), value, value2 }.validated()
}

/// `'O''Brien'` → `O'Brien`. Sin comillas alrededor, tal cual.
fn unquote(value: &str) -> String {
    match value.strip_prefix('\'').and_then(|v| v.strip_suffix('\'')) {
        Some(inner) => inner.replace("''", "'"),
        None => value.to_string(),
    }
}

/// Convierte el enlace en una petición para la interfaz (nombre de conexión → id).
pub fn to_request(link: Link, repo: &dyn ConnectionRepository) -> Result<OpenRequest, AppError> {
    let find = |key: &str| -> Result<String, AppError> {
        let all = repo.list()?;
        let lower = key.to_lowercase();
        all.iter()
            .find(|c| c.id == key)
            .or_else(|| all.iter().find(|c| c.name.trim().to_lowercase() == lower))
            .map(|c| c.id.clone())
            .ok_or_else(|| AppError::new(t!("agents.theLinkPointsToTheConnection", key = key)).with_code("NOT_FOUND"))
    };
    Ok(match link {
        Link::Table { connection, database, schema, table, filters } => OpenRequest::Table {
            connection_id: find(&connection)?,
            database,
            // Vacío: la interfaz usa el esquema por defecto del motor.
            schema: schema.unwrap_or_default(),
            table,
            filters,
            // Los enlaces nunca llevan SQL libre.
            where_sql: None,
        },
        Link::Query { connection, database, sql } => OpenRequest::Query { connection_id: find(&connection)?, database, sql },
    })
}
