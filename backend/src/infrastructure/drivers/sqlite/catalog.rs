//! Explorador sobre `sqlite_master` y los PRAGMA de SQLite. «Esquema» = base adjunta (`main`, …).

use rusqlite::Connection;

use super::errors::missing_table;
use super::errors::sqlite_error;
use super::values::{ident, literal};
use crate::modules::explorer::dtos::{ColumnInfo, ForeignKeyRef, IndexInfo, RelationInfo, SchemaInfo, TableKind, TableSummary};
use crate::modules::shared::errors::AppError;

type R<T> = Result<T, AppError>;

/// Con más tablas que esto no se cuentan filas al listar (sería lento): salen con 0.
const COUNT_TABLES_UP_TO: usize = 200;

pub fn schemas(c: &Connection) -> R<Vec<SchemaInfo>> {
    let mut stmt = c.prepare("PRAGMA database_list").map_err(sqlite_error)?;
    let names = stmt.query_map([], |r| r.get::<_, String>(1)).map_err(sqlite_error)?;
    names
        .filter(|n| n.as_deref().map(|n| n != "temp").unwrap_or(true))
        .map(|n| Ok(SchemaInfo { name: n.map_err(sqlite_error)? }))
        .collect()
}

pub fn tables(c: &Connection, schema: &str, only: Option<&str>) -> R<Vec<TableSummary>> {
    let sql = format!(
        "SELECT name, type FROM {}.sqlite_master WHERE type IN ('table', 'view') AND name NOT LIKE 'sqlite\\_%' ESCAPE '\\' ORDER BY name",
        ident(schema)
    );
    let mut stmt = c.prepare(&sql).map_err(sqlite_error)?;
    let rows: Vec<(String, String)> = stmt
        .query_map([], |r| Ok((r.get(0)?, r.get(1)?)))
        .map_err(sqlite_error)?
        .collect::<Result<_, _>>()
        .map_err(sqlite_error)?;
    let rows: Vec<_> = rows.into_iter().filter(|(n, _)| only.map(|o| o == n).unwrap_or(true)).collect();
    let count = rows.len() <= COUNT_TABLES_UP_TO;
    rows.into_iter()
        .map(|(name, kind)| {
            let kind = if kind == "view" { TableKind::View } else { TableKind::Table };
            let estimated_rows = if count && kind == TableKind::Table { row_count(c, schema, &name).unwrap_or(0) } else { 0 };
            Ok(TableSummary { schema: schema.to_string(), name, kind, estimated_rows, size_bytes: 0, comment: None })
        })
        .collect()
}

pub fn row_count(c: &Connection, schema: &str, table: &str) -> R<i64> {
    c.query_row(&format!("SELECT count(*) FROM {}.{}", ident(schema), ident(table)), [], |r| r.get(0)).map_err(sqlite_error)
}

pub fn table(c: &Connection, schema: &str, name: &str) -> R<TableSummary> {
    tables(c, schema, Some(name))?
        .into_iter()
        .next()
        .ok_or_else(|| missing_table(schema, name))
}

struct Fk {
    table: String,
    from: String,
    to: Option<String>,
    id: i64,
}

fn foreign_keys(c: &Connection, schema: &str, table: &str) -> R<Vec<Fk>> {
    let mut stmt = c.prepare(&format!("PRAGMA {}.foreign_key_list({})", ident(schema), literal(table))).map_err(sqlite_error)?;
    let fks = stmt
        .query_map([], |r| Ok(Fk { id: r.get(0)?, table: r.get(2)?, from: r.get(3)?, to: r.get(4)? }))
        .map_err(sqlite_error)?
        .collect::<Result<_, _>>()
        .map_err(sqlite_error)?;
    Ok(fks)
}

/// Columna de la PK de la tabla referenciada cuando la FK no la nombra (`REFERENCES t`).
fn pk_of(c: &Connection, schema: &str, table: &str) -> String {
    columns(c, schema, table).ok().and_then(|cols| cols.into_iter().find(|c| c.is_primary_key).map(|c| c.name)).unwrap_or_else(|| "rowid".into())
}

pub fn columns(c: &Connection, schema: &str, table: &str) -> R<Vec<ColumnInfo>> {
    let fks = foreign_keys(c, schema, table)?;
    let mut stmt = c.prepare(&format!("PRAGMA {}.table_info({})", ident(schema), literal(table))).map_err(sqlite_error)?;
    let rows: Vec<(String, String, bool, Option<String>, i64)> = stmt
        .query_map([], |r| Ok((r.get(1)?, r.get(2)?, r.get(3)?, r.get(4)?, r.get(5)?)))
        .map_err(sqlite_error)?
        .collect::<Result<_, _>>()
        .map_err(sqlite_error)?;
    Ok(rows
        .into_iter()
        .map(|(name, data_type, notnull, default_value, pk)| {
            let foreign_key = fks.iter().find(|f| f.from == name).map(|f| ForeignKeyRef {
                schema: schema.to_string(),
                table: f.table.clone(),
                column: f.to.clone().unwrap_or_else(|| pk_of(c, schema, &f.table)),
            });
            ColumnInfo {
                nullable: !notnull && pk == 0,
                data_type: if data_type.is_empty() { "any".into() } else { data_type.to_lowercase() },
                name,
                default_value,
                is_primary_key: pk > 0,
                foreign_key,
                comment: None,
            }
        })
        .collect())
}

pub fn indexes(c: &Connection, schema: &str, table: &str) -> R<Vec<IndexInfo>> {
    let mut stmt = c.prepare(&format!("PRAGMA {}.index_list({})", ident(schema), literal(table))).map_err(sqlite_error)?;
    let list: Vec<(String, bool, String)> = stmt
        .query_map([], |r| Ok((r.get(1)?, r.get(2)?, r.get(3)?)))
        .map_err(sqlite_error)?
        .collect::<Result<_, _>>()
        .map_err(sqlite_error)?;
    let mut out = Vec::new();
    for (name, unique, origin) in list {
        let mut s = c.prepare(&format!("PRAGMA {}.index_info({})", ident(schema), literal(&name))).map_err(sqlite_error)?;
        let cols: Vec<String> = s
            .query_map([], |r| r.get::<_, Option<String>>(2))
            .map_err(sqlite_error)?
            .filter_map(|r| r.ok().flatten())
            .collect();
        out.push(IndexInfo { name, columns: cols, is_unique: unique, is_primary: origin == "pk", method: "btree".into() });
    }
    // `INTEGER PRIMARY KEY` es el rowid y no tiene índice propio: se muestra igualmente.
    if !out.iter().any(|i| i.is_primary) {
        let pk: Vec<String> = columns(c, schema, table)?.into_iter().filter(|c| c.is_primary_key).map(|c| c.name).collect();
        if !pk.is_empty() {
            out.insert(0, IndexInfo { name: format!("{table}_pkey (rowid)"), columns: pk, is_unique: true, is_primary: true, method: "btree".into() });
        }
    }
    Ok(out)
}

pub fn relations_out(c: &Connection, schema: &str, table: &str) -> R<Vec<RelationInfo>> {
    Ok(foreign_keys(c, schema, table)?
        .into_iter()
        .map(|f| RelationInfo {
            from_table: format!("{schema}.{table}"),
            from_column: f.from,
            to_column: f.to.unwrap_or_else(|| pk_of(c, schema, &f.table)),
            to_table: format!("{schema}.{}", f.table),
            constraint_name: format!("fk_{table}_{}", f.id),
        })
        .collect())
}

pub fn relations_in(c: &Connection, schema: &str, table: &str) -> R<Vec<RelationInfo>> {
    let mut out = Vec::new();
    for t in tables(c, schema, None)?.into_iter().filter(|t| t.kind == TableKind::Table) {
        out.extend(relations_out(c, schema, &t.name)?.into_iter().filter(|r| r.to_table == format!("{schema}.{table}")));
    }
    Ok(out)
}

/// SQL original guardado por SQLite: tabla o vista, sus índices y sus triggers.
pub fn ddl(c: &Connection, schema: &str, table: &str) -> R<String> {
    let sql = format!(
        "SELECT sql FROM {}.sqlite_master WHERE sql IS NOT NULL AND (name = ?1 OR tbl_name = ?1)
         ORDER BY CASE type WHEN 'table' THEN 0 WHEN 'view' THEN 0 WHEN 'index' THEN 1 ELSE 2 END, name",
        ident(schema)
    );
    let mut stmt = c.prepare(&sql).map_err(sqlite_error)?;
    let parts: Vec<String> = stmt
        .query_map([table], |r| r.get(0))
        .map_err(sqlite_error)?
        .collect::<Result<_, _>>()
        .map_err(sqlite_error)?;
    if parts.is_empty() {
        return Err(missing_table(schema, table));
    }
    Ok(parts.iter().map(|p| format!("{};", p.trim_end_matches(';'))).collect::<Vec<_>>().join("\n\n"))
}
