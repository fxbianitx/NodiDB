//! Explorador sobre las tablas `system.*` de ClickHouse. En ClickHouse no hay esquemas: cada base es su único
//! esquema (como en MySQL). Los nombres van como parámetros (`{db:String}`), nunca pegados al SQL.

use serde_json::Value;

use super::errors::missing_table;
use super::client::{Client, Query};
use super::values::display_type;
use crate::modules::explorer::dtos::{ColumnInfo, DatabaseInfo, FunctionSummary, IndexInfo, TableKind, TableSummary};
use crate::modules::shared::errors::AppError;

type R<T> = Result<T, AppError>;

fn s(v: &Value) -> String {
    match v {
        Value::String(s) => s.clone(),
        Value::Null => String::new(),
        other => other.to_string(),
    }
}

fn i(v: &Value) -> i64 {
    s(v).parse().unwrap_or(0)
}

fn opt(v: &Value) -> Option<String> {
    Some(s(v)).filter(|x| !x.is_empty())
}

pub async fn databases(c: &Client) -> R<Vec<DatabaseInfo>> {
    let q = Query::new(
        "SELECT name FROM system.databases WHERE name NOT IN ('system', 'information_schema', 'INFORMATION_SCHEMA') ORDER BY name",
        "",
    );
    Ok(c.fetch(&q.read_only()).await?.iter().map(|r| DatabaseInfo { name: s(&r[0]) }).collect())
}

fn kind(engine: &str) -> TableKind {
    match engine {
        "View" | "LiveView" | "WindowView" => TableKind::View,
        "MaterializedView" => TableKind::MaterializedView,
        _ => TableKind::Table,
    }
}

pub async fn tables(c: &Client, db: &str, only: Option<&str>) -> R<Vec<TableSummary>> {
    let mut sql = "SELECT name, engine, total_rows, total_bytes, comment FROM system.tables
                    WHERE database = {db:String} AND NOT is_temporary"
        .to_string();
    let mut q = Query::new("", "").param("db", db);
    if let Some(t) = only {
        sql.push_str(" AND name = {t:String}");
        q = q.param("t", t);
    }
    sql.push_str(" ORDER BY name");
    q.sql = sql;
    Ok(c.fetch(&q.read_only())
        .await?
        .iter()
        .map(|r| TableSummary {
            schema: db.to_string(),
            name: s(&r[0]),
            kind: kind(&s(&r[1])),
            estimated_rows: i(&r[2]),
            size_bytes: i(&r[3]),
            comment: opt(&r[4]),
        })
        .collect())
}

pub async fn table(c: &Client, db: &str, name: &str) -> R<TableSummary> {
    tables(c, db, Some(name)).await?.into_iter().next().ok_or_else(|| {
        missing_table(db, name)
    })
}

pub async fn columns(c: &Client, db: &str, table: &str) -> R<Vec<ColumnInfo>> {
    let q = Query::new(
        "SELECT name, type, default_expression, comment, is_in_primary_key FROM system.columns
          WHERE database = {db:String} AND table = {t:String} ORDER BY position",
        "",
    )
    .param("db", db)
    .param("t", table);
    Ok(c.fetch(&q.read_only())
        .await?
        .iter()
        .map(|r| {
            let t = s(&r[1]);
            ColumnInfo {
                name: s(&r[0]),
                nullable: t.contains("Nullable("),
                data_type: display_type(&t),
                default_value: opt(&r[2]),
                is_primary_key: i(&r[4]) == 1,
                foreign_key: None,
                comment: opt(&r[3]),
            }
        })
        .collect())
}

/// Clave primaria / de ordenación (MergeTree) e índices de salto de datos.
pub async fn indexes(c: &Client, db: &str, table: &str) -> R<Vec<IndexInfo>> {
    let keys = Query::new("SELECT primary_key, sorting_key FROM system.tables WHERE database = {db:String} AND name = {t:String}", "")
        .param("db", db)
        .param("t", table);
    let mut out = Vec::new();
    let split = |k: &str| k.split(',').map(|p| p.trim().to_string()).filter(|p| !p.is_empty()).collect::<Vec<_>>();
    if let Some(r) = c.fetch(&keys.read_only()).await?.first() {
        let (pk, sk) = (s(&r[0]), s(&r[1]));
        if !pk.is_empty() {
            out.push(IndexInfo { name: "PRIMARY KEY".into(), columns: split(&pk), is_unique: false, is_primary: true, method: "sparse".into() });
        }
        if !sk.is_empty() && sk != pk {
            out.push(IndexInfo { name: "ORDER BY".into(), columns: split(&sk), is_unique: false, is_primary: false, method: "sorting".into() });
        }
    }
    let skip = Query::new("SELECT name, type, expr FROM system.data_skipping_indices WHERE database = {db:String} AND table = {t:String} ORDER BY name", "")
        .param("db", db)
        .param("t", table);
    for r in c.fetch(&skip.read_only()).await? {
        out.push(IndexInfo { name: s(&r[0]), columns: split(&s(&r[2])), is_unique: false, is_primary: false, method: s(&r[1]) });
    }
    Ok(out)
}

/// Funciones SQL creadas con CREATE FUNCTION (son globales: salen en todas las bases).
pub async fn functions(c: &Client, db: &str) -> R<Vec<FunctionSummary>> {
    let q = Query::new("SELECT name, create_query FROM system.functions WHERE origin = 'SQLUserDefined' ORDER BY name", "");
    Ok(c.fetch(&q.read_only())
        .await?
        .iter()
        .map(|r| {
            let create = s(&r[1]);
            // «CREATE FUNCTION f AS (a, b) -> …» → «a, b».
            let args = create.split_once(" AS (").and_then(|(_, rest)| rest.split_once(')')).map(|(a, _)| a.to_string()).unwrap_or_default();
            FunctionSummary { schema: db.to_string(), name: s(&r[0]), return_type: String::new(), arguments: args }
        })
        .collect())
}

pub async fn ddl(c: &Client, db: &str, table: &str) -> R<String> {
    let q = Query::new("SELECT create_table_query FROM system.tables WHERE database = {db:String} AND name = {t:String}", "")
        .param("db", db)
        .param("t", table);
    match c.fetch(&q.read_only()).await?.first() {
        Some(r) => Ok(format!("{};", s(&r[0]).trim_end_matches(';'))),
        None => Err(missing_table(db, table)),
    }
}
