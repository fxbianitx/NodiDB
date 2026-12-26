//! Catálogo de MySQL desde `information_schema` (vale también para MariaDB y TiDB).
//! En MySQL «base de datos» y «esquema» son lo mismo: cada base tiene un único esquema con su nombre.

use std::collections::BTreeMap;

use mysql_async::prelude::Queryable;
use mysql_async::Conn;

use super::errors::{db_message, my_error};
use crate::modules::shared::db_message::Severity;
use crate::modules::explorer::dtos::{
    ColumnInfo, DatabaseInfo, ForeignKeyRef, FunctionSummary, IndexInfo, RelationInfo, TableKind, TableSummary,
};
use crate::modules::shared::errors::AppError;
use crate::modules::shared::i18n::tr;

type R<T> = Result<T, AppError>;

/// Bases internas del servidor: se ocultan salvo que no haya otras.
const SYSTEM_DATABASES: [&str; 4] = ["information_schema", "mysql", "performance_schema", "sys"];

/// Identificador entre comillas invertidas (`` ` `` se duplica).
pub fn ident(name: &str) -> String {
    format!("`{}`", name.replace('`', "``"))
}

/// Literal de texto para mostrar o para ajustes de sesión (comillas y barras escapadas).
pub fn literal(value: &str) -> String {
    format!("'{}'", value.replace('\\', "\\\\").replace('\'', "''"))
}

pub async fn databases(c: &mut Conn, engine: &str) -> R<Vec<DatabaseInfo>> {
    let names: Vec<String> = c.query("SHOW DATABASES").await.map_err(|e| my_error(engine, e))?;
    let user: Vec<String> = names.iter().filter(|n| !SYSTEM_DATABASES.contains(&n.as_str())).cloned().collect();
    let list = if user.is_empty() { names } else { user };
    Ok(list.into_iter().map(|name| DatabaseInfo { name }).collect())
}

type TableRow = (String, String, Option<u64>, Option<u64>, Option<String>);

const TABLES_SQL: &str = "SELECT TABLE_NAME, TABLE_TYPE, TABLE_ROWS, COALESCE(DATA_LENGTH, 0) + COALESCE(INDEX_LENGTH, 0), TABLE_COMMENT
     FROM information_schema.TABLES WHERE TABLE_SCHEMA = ?";

fn summary(schema: &str, (name, kind, rows, size, comment): TableRow) -> TableSummary {
    TableSummary {
        schema: schema.to_string(),
        name,
        kind: if kind == "BASE TABLE" { TableKind::Table } else { TableKind::View },
        estimated_rows: rows.unwrap_or(0) as i64,
        size_bytes: size.unwrap_or(0) as i64,
        // Las vistas traen «VIEW» como comentario: no aporta nada.
        comment: comment.filter(|c| !c.is_empty() && c != "VIEW"),
    }
}

pub async fn tables(c: &mut Conn, engine: &str, schema: &str) -> R<Vec<TableSummary>> {
    let rows: Vec<TableRow> = c
        .exec(format!("{TABLES_SQL} ORDER BY TABLE_NAME"), (schema,))
        .await
        .map_err(|e| my_error(engine, e))?;
    Ok(rows.into_iter().map(|r| summary(schema, r)).collect())
}

pub async fn table(c: &mut Conn, engine: &str, schema: &str, name: &str) -> R<TableSummary> {
    let row: Option<TableRow> = c
        .exec_first(format!("{TABLES_SQL} AND TABLE_NAME = ?"), (schema, name))
        .await
        .map_err(|e| my_error(engine, e))?;
    row.map(|r| summary(schema, r)).ok_or_else(|| not_found(engine, schema, name))
}

/// Mismo error que daría el servidor (1146), para que se explique igual.
pub fn not_found(engine: &str, schema: &str, table: &str) -> AppError {
    AppError::from_db(db_message(engine, Severity::Error, 1146, &format!("Table '{schema}.{table}' doesn't exist")))
}

/// Columnas con su clave foránea (si la tienen). `bulk` las pide con el mismo texto para todo el esquema.
pub(super) const COLUMN_FIELDS: &str = "c.COLUMN_NAME, c.COLUMN_TYPE, c.IS_NULLABLE, c.COLUMN_DEFAULT, c.COLUMN_KEY, c.COLUMN_COMMENT, c.EXTRA,
     k.REFERENCED_TABLE_SCHEMA, k.REFERENCED_TABLE_NAME, k.REFERENCED_COLUMN_NAME";
pub(super) const COLUMNS_FROM: &str = "FROM information_schema.COLUMNS c
     LEFT JOIN information_schema.KEY_COLUMN_USAGE k
       ON k.TABLE_SCHEMA = c.TABLE_SCHEMA AND k.TABLE_NAME = c.TABLE_NAME AND k.COLUMN_NAME = c.COLUMN_NAME
      AND k.REFERENCED_TABLE_NAME IS NOT NULL";
pub(super) type ColumnRow = (String, String, String, Option<String>, String, Option<String>, String, Option<String>, Option<String>, Option<String>);

/// Añade una columna (en orden). Una columna con varias claves foráneas sale repetida: basta la primera.
pub(super) fn push_column(out: &mut Vec<ColumnInfo>, row: ColumnRow) {
    let (name, data_type, nullable, default, key, comment, extra, ref_schema, ref_table, ref_column) = row;
    if out.last().is_some_and(|c| c.name == name) {
        return;
    }
    let default_value = default.or_else(|| extra.to_lowercase().contains("auto_increment").then(|| "auto_increment".to_string()));
    out.push(ColumnInfo {
        name,
        data_type,
        nullable: nullable == "YES",
        default_value,
        is_primary_key: key == "PRI",
        foreign_key: match (ref_schema, ref_table, ref_column) {
            (Some(schema), Some(table), Some(column)) => Some(ForeignKeyRef { schema, table, column }),
            _ => None,
        },
        comment: comment.filter(|c| !c.is_empty()),
    });
}

pub async fn columns(c: &mut Conn, engine: &str, schema: &str, table: &str) -> R<Vec<ColumnInfo>> {
    let rows: Vec<ColumnRow> = c
        .exec(
            format!("SELECT {COLUMN_FIELDS} {COLUMNS_FROM} WHERE c.TABLE_SCHEMA = ? AND c.TABLE_NAME = ? ORDER BY c.ORDINAL_POSITION"),
            (schema, table),
        )
        .await
        .map_err(|e| my_error(engine, e))?;
    let mut out: Vec<ColumnInfo> = Vec::new();
    for row in rows {
        push_column(&mut out, row);
    }
    Ok(out)
}

pub async fn functions(c: &mut Conn, engine: &str, schema: &str) -> R<Vec<FunctionSummary>> {
    // Las funciones solo tienen parámetros de entrada: el modo (IN) se omite.
    let rows: Vec<(String, Option<String>, Option<String>)> = c
        .exec(
            "SELECT r.ROUTINE_NAME, r.DTD_IDENTIFIER,
                    (SELECT GROUP_CONCAT(TRIM(CONCAT(IF(r.ROUTINE_TYPE = 'FUNCTION', '', COALESCE(p.PARAMETER_MODE, '')), ' ', p.PARAMETER_NAME, ' ', p.DTD_IDENTIFIER))
                            ORDER BY p.ORDINAL_POSITION SEPARATOR ', ')
                     FROM information_schema.PARAMETERS p
                     WHERE p.SPECIFIC_SCHEMA = r.ROUTINE_SCHEMA AND p.SPECIFIC_NAME = r.SPECIFIC_NAME AND p.ORDINAL_POSITION > 0)
             FROM information_schema.ROUTINES r
             WHERE r.ROUTINE_SCHEMA = ?
             ORDER BY r.ROUTINE_NAME",
            (schema,),
        )
        .await
        .map_err(|e| my_error(engine, e))?;
    Ok(rows
        .into_iter()
        .map(|(name, ret, args)| FunctionSummary {
            schema: schema.to_string(),
            name,
            return_type: ret.unwrap_or_default(),
            arguments: args.unwrap_or_default(),
        })
        .collect())
}

pub(super) type IndexRow = (String, Option<String>, i64, String);

pub async fn indexes(c: &mut Conn, engine: &str, schema: &str, table: &str) -> R<Vec<IndexInfo>> {
    let rows: Vec<IndexRow> = c
        .exec(
            "SELECT INDEX_NAME, COLUMN_NAME, NON_UNIQUE, INDEX_TYPE
             FROM information_schema.STATISTICS
             WHERE TABLE_SCHEMA = ? AND TABLE_NAME = ?
             ORDER BY INDEX_NAME = 'PRIMARY' DESC, INDEX_NAME, SEQ_IN_INDEX",
            (schema, table),
        )
        .await
        .map_err(|e| my_error(engine, e))?;
    Ok(group_indexes(rows))
}

/// Agrupa las columnas de cada índice conservando el orden de las filas (PRIMARY primero, luego por nombre).
pub(super) fn group_indexes(rows: Vec<IndexRow>) -> Vec<IndexInfo> {
    let mut order: Vec<String> = Vec::new();
    let mut by_name: BTreeMap<String, IndexInfo> = BTreeMap::new();
    for (name, column, non_unique, method) in rows {
        let entry = by_name.entry(name.clone()).or_insert_with(|| {
            order.push(name.clone());
            IndexInfo {
                is_primary: name == "PRIMARY",
                is_unique: non_unique == 0,
                method: method.to_lowercase(),
                name,
                columns: Vec::new(),
            }
        });
        // Índices funcionales (MySQL 8) no tienen columna.
        entry.columns.push(column.unwrap_or_else(|| tr!("driver.expression").into()));
    }
    order.into_iter().filter_map(|n| by_name.remove(&n)).collect()
}

/// `outgoing`: claves foráneas de esta tabla; si no, las que apuntan a ella.
pub async fn relations(c: &mut Conn, engine: &str, schema: &str, table: &str, outgoing: bool) -> R<Vec<RelationInfo>> {
    let filter = if outgoing {
        "TABLE_SCHEMA = ? AND TABLE_NAME = ? AND REFERENCED_TABLE_NAME IS NOT NULL"
    } else {
        "REFERENCED_TABLE_SCHEMA = ? AND REFERENCED_TABLE_NAME = ?"
    };
    let rows: Vec<RelationRow> = c
        .exec(format!("{RELATIONS_SELECT} WHERE {filter} ORDER BY CONSTRAINT_NAME, ORDINAL_POSITION"), (schema, table))
        .await
        .map_err(|e| my_error(engine, e))?;
    Ok(rows.into_iter().map(relation).collect())
}

pub(super) const RELATIONS_SELECT: &str = "SELECT TABLE_SCHEMA, TABLE_NAME, COLUMN_NAME, REFERENCED_TABLE_SCHEMA, REFERENCED_TABLE_NAME,
            REFERENCED_COLUMN_NAME, CONSTRAINT_NAME
     FROM information_schema.KEY_COLUMN_USAGE";
pub(super) type RelationRow = (String, String, String, String, String, String, String);

pub(super) fn relation((fs, ft, fc, ts, tt, tc, constraint_name): RelationRow) -> RelationInfo {
    RelationInfo { from_table: format!("{fs}.{ft}"), from_column: fc, to_table: format!("{ts}.{tt}"), to_column: tc, constraint_name }
}

pub async fn ddl(c: &mut Conn, engine: &str, schema: &str, table: &str) -> R<String> {
    // Vale para tablas y vistas: la segunda columna es la sentencia CREATE.
    let row: Option<mysql_async::Row> = c
        .query_first(format!("SHOW CREATE TABLE {}.{}", ident(schema), ident(table)))
        .await
        .map_err(|e| my_error(engine, e))?;
    let sql: Option<String> = row.and_then(|r| r.get_opt(1).and_then(Result::ok));
    sql.map(|s| format!("{s};")).ok_or_else(|| not_found(engine, schema, table))
}
