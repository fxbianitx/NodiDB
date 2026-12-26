//! Edición de filas en MySQL/MariaDB. Valores como parámetros de texto (`?`): el servidor los convierte al
//! tipo de la columna (y, en modo estricto, rechaza lo que no cabe en vez de recortarlo).

use std::time::Instant;

use mysql_async::prelude::Queryable;
use mysql_async::{Conn, Params, Transaction, TxOpts, Value as My};
use serde_json::Value;

use super::catalog::{ident, literal, not_found};
use super::errors::my_error;
use super::values::{columns_meta, row_values};
use crate::modules::editing::dtos::{AccessReason, ConnectionAccess, InputKind, SavedRow, TableAccess, UpdateRowsRequest, UpdateRowsResult};
use crate::modules::editing::{self, options, EditColumn, EditableTable, InsertPlan, Plan, Step};
use crate::modules::query::cells::Cells;
use crate::modules::query::dtos::ColumnMeta;
use crate::modules::shared::errors::AppError;

/// Tipos que la tabla muestra resumidos («(binario N B)», «(geometry …)») o como número (BIT).
const OPAQUE_TYPES: &[&str] = &[
    "binary", "varbinary", "tinyblob", "blob", "mediumblob", "longblob", "bit", "geometry", "point", "linestring", "polygon",
    "multipoint", "multilinestring", "multipolygon", "geometrycollection", "geomcollection", "vector",
];

pub async fn connection_access(c: &mut Conn, engine: &str, read_only_setting: bool) -> Result<ConnectionAccess, AppError> {
    let row: Option<(Option<String>, Option<i64>)> =
        c.query_first("SELECT CURRENT_USER(), @@global.read_only").await.map_err(|e| my_error(engine, e))?;
    let (user, server_read_only) = row.unwrap_or((None, None));
    Ok(if read_only_setting {
        ConnectionAccess::blocked(AccessReason::ReadOnlySetting, user)
    } else if server_read_only.unwrap_or(0) != 0 {
        // Réplicas y servidores con `read_only = ON`.
        ConnectionAccess::blocked(AccessReason::ReadOnlyServer, user)
    } else {
        ConnectionAccess::writable(user)
    })
}

/// `information_schema.COLUMNS.PRIVILEGES` ya trae los permisos efectivos del usuario actual sobre cada
/// columna (globales, de la base, de la tabla, de la columna y de sus roles activos).
pub async fn table(c: &mut Conn, engine: &str, schema: &str, table: &str) -> Result<Option<EditableTable>, AppError> {
    type Row = (String, String, String, String, String, Option<String>, String, String, i64);
    let rows: Vec<Row> = c
        .exec(
            "SELECT t.TABLE_TYPE, c.COLUMN_NAME, LOWER(c.DATA_TYPE), c.COLUMN_KEY, UPPER(c.EXTRA), c.PRIVILEGES,
                    LOWER(c.COLUMN_TYPE), c.IS_NULLABLE, c.COLUMN_DEFAULT IS NOT NULL
             FROM information_schema.TABLES t
             JOIN information_schema.COLUMNS c ON c.TABLE_SCHEMA = t.TABLE_SCHEMA AND c.TABLE_NAME = t.TABLE_NAME
             WHERE t.TABLE_SCHEMA = ? AND t.TABLE_NAME = ?
             ORDER BY c.ORDINAL_POSITION",
            (schema, table),
        )
        .await
        .map_err(|e| my_error(engine, e))?;
    let Some(first) = rows.first() else { return Ok(None) };
    let is_table = first.0 == "BASE TABLE";
    let checks = checks(c, schema, table).await;
    let columns = rows
        .iter()
        .map(|(_, name, data_type, key, extra, privileges, column_type, nullable, has_default)| {
            let plain = !OPAQUE_TYPES.contains(&data_type.as_str());
            // «VIRTUAL GENERATED», «STORED GENERATED», «PERSISTENT» (MariaDB); no «DEFAULT_GENERATED».
            let generated = ["VIRTUAL", "STORED", "PERSISTENT"].iter().any(|g| extra.contains(g));
            let mut col = EditColumn {
                key: key == "PRI",
                key_supported: plain && data_type != "json",
                writable: plain && !generated,
                can_update: has_privilege(privileges.as_deref(), "update"),
                can_insert: has_privilege(privileges.as_deref(), "insert"),
                has_default: *has_default != 0 || generated || extra.contains("AUTO_INCREMENT"),
                nullable: nullable == "YES",
                ..EditColumn::new(name.clone(), data_type)
            };
            // BOOLEAN es `tinyint(1)` en MySQL: 1 y 0.
            let opts = if column_type == "tinyint(1)" {
                col.input = InputKind::Boolean;
                Some(vec!["1".into(), "0".into()])
            } else {
                options::mysql_enum(column_type).or_else(|| checks.iter().find_map(|k| options::check_in_list(k, name)))
            };
            col.with_options(opts)
        })
        .collect::<Vec<EditColumn>>();
    // INSERT se ve por columna; DELETE no sale en `COLUMNS.PRIVILEGES`: decide el servidor.
    let mut t = EditableTable::new(is_table, columns);
    t.can_insert = t.columns.iter().any(|c| c.can_insert);
    Ok(Some(t))
}

/// Texto de las restricciones CHECK de la tabla. Servidores sin `CHECK_CONSTRAINTS` (MySQL < 8.0.16): ninguna.
async fn checks(c: &mut Conn, schema: &str, table: &str) -> Vec<String> {
    c.exec(
        "SELECT cc.CHECK_CLAUSE
         FROM information_schema.TABLE_CONSTRAINTS tc
         JOIN information_schema.CHECK_CONSTRAINTS cc
           ON cc.CONSTRAINT_SCHEMA = tc.CONSTRAINT_SCHEMA AND cc.CONSTRAINT_NAME = tc.CONSTRAINT_NAME
         WHERE tc.TABLE_SCHEMA = ? AND tc.TABLE_NAME = ? AND tc.CONSTRAINT_TYPE = 'CHECK'",
        (schema, table),
    )
    .await
    .unwrap_or_default()
}

/// Sin dato de permisos (servidores que no rellenan la columna) se supone que sí: el servidor decide.
fn has_privilege(privileges: Option<&str>, privilege: &str) -> bool {
    match privileges.map(str::trim) {
        None | Some("") => true,
        Some(p) => p.split(',').any(|x| x.trim().eq_ignore_ascii_case(privilege)),
    }
}

pub async fn table_access(c: &mut Conn, engine: &str, read_only_setting: bool, schema: &str, name: &str) -> Result<TableAccess, AppError> {
    let conn = connection_access(c, engine, read_only_setting).await?;
    match table(c, engine, schema, name).await? {
        Some(t) => Ok(editing::access(&conn, &t)),
        None => Err(not_found(engine, schema, name)),
    }
}

fn params(values: impl IntoIterator<Item = Option<String>>) -> Params {
    Params::Positional(values.into_iter().map(|v| v.map(My::from).unwrap_or(My::NULL)).collect())
}

fn conditions(pairs: &[(String, String)]) -> String {
    pairs.iter().map(|(c, _)| format!("{} = ?", ident(c))).collect::<Vec<_>>().join(" AND ")
}

pub async fn update_rows(c: &mut Conn, engine: &str, read_only_setting: bool, req: &UpdateRowsRequest) -> Result<UpdateRowsResult, AppError> {
    let conn = connection_access(c, engine, read_only_setting).await?;
    let t = table(c, engine, &req.schema, &req.table).await?.ok_or_else(|| not_found(engine, &req.schema, &req.table))?;
    let batch = editing::batch(req, &t, &editing::access(&conn, &t))?;
    let from = format!("{}.{}", ident(&req.schema), ident(&req.table));
    let statements = batch.statements(&from, req, "() VALUES ()", ident, literal);
    if req.dry_run {
        return Ok(UpdateRowsResult { statements, rows: Vec::new(), inserted: 0, deleted: 0, duration_ms: 0 });
    }
    let started = Instant::now();
    let mut tx = c.start_transaction(TxOpts::default()).await.map_err(|e| my_error(engine, e))?;
    let mut rows = Vec::with_capacity(batch.updates.len());
    for (i, step) in batch.steps() {
        let done = match step {
            Step::Delete(key) => delete(&mut tx, engine, &from, key).await,
            Step::Update(plan) => write(&mut tx, engine, &from, plan).await.map(|(columns, row)| rows.push(SavedRow { columns, row })),
            Step::Insert(plan) => insert(&mut tx, engine, &from, plan).await,
        };
        if let Err(e) = done {
            // Nada se guarda si un paso falla.
            let _ = tx.rollback().await;
            return Err(e.with_row(i));
        }
    }
    tx.commit().await.map_err(|e| my_error(engine, e))?;
    let (inserted, deleted) = (batch.inserts.len(), batch.deletes.len());
    Ok(UpdateRowsResult { statements, rows, inserted, deleted, duration_ms: started.elapsed().as_millis() as u64 })
}

async fn delete(tx: &mut Transaction<'_>, engine: &str, from: &str, key: &[(String, String)]) -> Result<(), AppError> {
    tx.exec_drop(format!("DELETE FROM {from} WHERE {}", conditions(key)), params(key.iter().map(|(_, v)| Some(v.clone()))))
        .await
        .map_err(|e| my_error(engine, e))?;
    editing::check_deleted(tx.affected_rows() as usize)
}

async fn insert(tx: &mut Transaction<'_>, engine: &str, from: &str, plan: &InsertPlan) -> Result<(), AppError> {
    let cols: Vec<String> = plan.values.iter().map(|(c, _)| ident(c)).collect();
    let marks = vec!["?"; plan.values.len()].join(", ");
    tx.exec_drop(format!("INSERT INTO {from} ({}) VALUES ({marks})", cols.join(", ")), params(plan.values.iter().map(|(_, v)| v.clone())))
        .await
        .map_err(|e| my_error(engine, e))?;
    editing::check_inserted(tx.affected_rows() as usize)
}

async fn select(tx: &mut Transaction<'_>, engine: &str, sql: String, key: &[(String, String)]) -> Result<(Vec<ColumnMeta>, Vec<Vec<Value>>), AppError> {
    let mut result = tx.exec_iter(sql, params(key.iter().map(|(_, v)| Some(v.clone())))).await.map_err(|e| my_error(engine, e))?;
    let meta = result.columns().map(|cols| columns_meta(&cols)).unwrap_or_default();
    let rows: Vec<mysql_async::Row> = result.collect().await.map_err(|e| my_error(engine, e))?;
    result.drop_result().await.map_err(|e| my_error(engine, e))?;
    Ok((meta, rows.iter().map(|r| row_values(r, &mut Cells::shown())).collect()))
}

async fn write(tx: &mut Transaction<'_>, engine: &str, from: &str, plan: &Plan) -> Result<(Vec<ColumnMeta>, Vec<Value>), AppError> {
    // 1. Bloquea la fila y comprueba que sigue como la vio el usuario.
    let (meta, rows) = select(tx, engine, format!("SELECT * FROM {from} WHERE {} LIMIT 2 FOR UPDATE", conditions(&plan.key)), &plan.key).await?;
    let names: Vec<String> = meta.iter().map(|m| m.name.clone()).collect();
    editing::check_current(plan, &names, &rows)?;

    // 2. Escribe. MySQL cuenta como afectadas solo las filas que cambian: se relee por la clave nueva.
    let set: Vec<String> = plan.set.iter().map(|(c, _)| format!("{} = ?", ident(c))).collect();
    let values = plan.set.iter().map(|(_, v)| v.clone()).chain(plan.key.iter().map(|(_, v)| Some(v.clone())));
    tx.exec_drop(format!("UPDATE {from} SET {} WHERE {}", set.join(", "), conditions(&plan.key)), params(values))
        .await
        .map_err(|e| my_error(engine, e))?;
    let (meta, mut rows) = select(tx, engine, format!("SELECT * FROM {from} WHERE {} LIMIT 2", conditions(&plan.new_key)), &plan.new_key).await?;
    editing::check_updated(rows.len())?;
    Ok((meta, rows.remove(0)))
}
