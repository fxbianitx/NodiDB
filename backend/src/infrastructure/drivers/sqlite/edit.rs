//! Edición de filas en SQLite. Valores como parámetros de texto: la afinidad de cada columna los convierte
//! (un `'7'` en una columna INTEGER se guarda como 7 y se encuentra al comparar).

use std::time::Instant;

use rusqlite::{Connection, ToSql, Transaction, TransactionBehavior};

use super::errors::missing_table;
use super::errors::sqlite_error;
use super::run::read_rows;
use super::values::{ident, literal};
use crate::modules::editing::dtos::{AccessReason, ConnectionAccess, InputKind, SavedRow, TableAccess, UpdateRowsRequest, UpdateRowsResult};
use crate::modules::editing::{self, options, EditColumn, EditableTable, InsertPlan, Plan, Step};
use crate::modules::shared::errors::AppError;

pub fn connection_access(c: &Connection, read_only_setting: bool, schema: &str) -> Result<ConnectionAccess, AppError> {
    Ok(if read_only_setting {
        ConnectionAccess::blocked(AccessReason::ReadOnlySetting, None)
    } else if c.is_readonly(schema).map_err(sqlite_error)? {
        // Sin permiso de escritura en el archivo (o en su carpeta), SQLite lo abre solo para leer.
        ConnectionAccess::blocked(AccessReason::ReadOnlyFile, None)
    } else {
        ConnectionAccess::writable(None)
    })
}

pub fn table(c: &Connection, schema: &str, table: &str) -> Result<Option<EditableTable>, AppError> {
    let kind: Option<(String, Option<String>)> = c
        .prepare(&format!("SELECT type, sql FROM {}.sqlite_master WHERE name = ?1 AND type IN ('table', 'view')", ident(schema)))
        .and_then(|mut s| s.query_row([table], |r| Ok((r.get(0)?, r.get(1)?))))
        .map(Some)
        .or_else(|e| if e == rusqlite::Error::QueryReturnedNoRows { Ok(None) } else { Err(e) })
        .map_err(sqlite_error)?;
    let Some((kind, sql)) = kind else { return Ok(None) };
    let sql = sql.unwrap_or_default();
    // Las tablas virtuales (FTS…) no tienen clave ni se editan como las normales.
    let is_virtual = sql.trim_start().to_uppercase().starts_with("CREATE VIRTUAL");
    let checks = options::check_clauses(&sql);
    let mut stmt = c.prepare(&format!("PRAGMA {}.table_xinfo({})", ident(schema), literal(table))).map_err(sqlite_error)?;
    type Info = (String, String, bool, Option<String>, i64, i64);
    let rows: Vec<Info> = stmt
        .query_map([], |r| Ok((r.get(1)?, r.get::<_, Option<String>>(2)?.unwrap_or_default(), r.get(3)?, r.get(4)?, r.get(5)?, r.get(6)?)))
        .map_err(sqlite_error)?
        .collect::<Result<_, _>>()
        .map_err(sqlite_error)?;
    // `INTEGER PRIMARY KEY` (única columna de la clave) es el rowid: si no se da, SQLite pone el siguiente.
    let key_count = rows.iter().filter(|r| r.4 > 0).count();
    let columns = rows
        .into_iter()
        // hidden = 1: columnas ocultas de tablas virtuales (no salen en SELECT *).
        .filter(|(_, _, _, _, _, hidden)| *hidden != 1)
        .map(|(name, decl, notnull, default, pk, hidden)| {
            let rowid = pk == 1 && key_count == 1 && decl.trim().eq_ignore_ascii_case("integer");
            let plain = !decl.to_uppercase().contains("BLOB");
            let col = EditColumn::new(name, &decl);
            // SQLite guarda los booleanos como 0/1.
            let opts = checks.iter().find_map(|c| options::check_in_list(c, &col.name)).or_else(|| (col.input == InputKind::Boolean).then(|| vec!["1".into(), "0".into()]));
            EditColumn {
                key: pk > 0,
                key_supported: plain,
                // hidden = 2 o 3: columnas generadas.
                writable: plain && hidden == 0,
                has_default: default.is_some() || rowid || hidden != 0,
                nullable: !notnull && pk == 0,
                ..col
            }
            .with_options(opts)
        })
        .collect();
    Ok(Some(EditableTable::new(kind == "table" && !is_virtual, columns)))
}

pub fn table_access(c: &Connection, read_only_setting: bool, schema: &str, name: &str) -> Result<TableAccess, AppError> {
    let conn = connection_access(c, read_only_setting, schema)?;
    match table(c, schema, name)? {
        Some(t) => Ok(editing::access(&conn, &t)),
        None => Err(missing_table(schema, name)),
    }
}

fn conditions(pairs: &[(String, String)], first: usize) -> String {
    pairs.iter().enumerate().map(|(i, (c, _))| format!("{} = ?{}", ident(c), first + i)).collect::<Vec<_>>().join(" AND ")
}

pub fn update_rows(c: &Connection, read_only_setting: bool, req: &UpdateRowsRequest) -> Result<UpdateRowsResult, AppError> {
    let conn = connection_access(c, read_only_setting, &req.schema)?;
    let t = table(c, &req.schema, &req.table)?.ok_or_else(|| missing_table(&req.schema, &req.table))?;
    let batch = editing::batch(req, &t, &editing::access(&conn, &t))?;
    let from = format!("{}.{}", ident(&req.schema), ident(&req.table));
    let statements = batch.statements(&from, req, "DEFAULT VALUES", ident, literal);
    if req.dry_run {
        return Ok(UpdateRowsResult { statements, rows: Vec::new(), inserted: 0, deleted: 0, duration_ms: 0 });
    }
    let started = Instant::now();
    // IMMEDIATE: toma ya el bloqueo de escritura, así nadie cambia las filas entre la comprobación y el UPDATE.
    // Si algo falla, la transacción se deshace al soltarla: no se guarda ninguna fila.
    let tx = Transaction::new_unchecked(c, TransactionBehavior::Immediate).map_err(sqlite_error)?;
    let mut rows = Vec::with_capacity(batch.updates.len());
    for (i, step) in batch.steps() {
        let done = match step {
            Step::Delete(key) => delete(&tx, &from, key),
            Step::Update(plan) => write(&tx, &from, plan).map(|(columns, row)| rows.push(SavedRow { columns, row })),
            Step::Insert(plan) => insert(&tx, &from, plan),
        };
        done.map_err(|e| e.with_row(i))?;
    }
    tx.commit().map_err(sqlite_error)?;
    let (inserted, deleted) = (batch.inserts.len(), batch.deletes.len());
    Ok(UpdateRowsResult { statements, rows, inserted, deleted, duration_ms: started.elapsed().as_millis() as u64 })
}

fn delete(c: &Connection, from: &str, key: &[(String, String)]) -> Result<(), AppError> {
    let params: Vec<&dyn ToSql> = key.iter().map(|(_, v)| v as &dyn ToSql).collect();
    let n = c.execute(&format!("DELETE FROM {from} WHERE {}", conditions(key, 1)), params.as_slice()).map_err(sqlite_error)?;
    editing::check_deleted(n)
}

fn insert(c: &Connection, from: &str, plan: &InsertPlan) -> Result<(), AppError> {
    let sql = if plan.values.is_empty() {
        format!("INSERT INTO {from} DEFAULT VALUES")
    } else {
        let cols: Vec<String> = plan.values.iter().map(|(c, _)| ident(c)).collect();
        let marks: Vec<String> = (1..=plan.values.len()).map(|i| format!("?{i}")).collect();
        format!("INSERT INTO {from} ({}) VALUES ({})", cols.join(", "), marks.join(", "))
    };
    let params: Vec<&dyn ToSql> = plan.values.iter().map(|(_, v)| v as &dyn ToSql).collect();
    let n = c.execute(&sql, params.as_slice()).map_err(sqlite_error)?;
    editing::check_inserted(n)
}

type Row = (Vec<crate::modules::query::dtos::ColumnMeta>, Vec<serde_json::Value>);

fn write(c: &Connection, from: &str, plan: &Plan) -> Result<Row, AppError> {
    // 1. Comprueba que la fila sigue como la vio el usuario.
    let key: Vec<&dyn ToSql> = plan.key.iter().map(|(_, v)| v as &dyn ToSql).collect();
    let mut stmt = c.prepare(&format!("SELECT * FROM {from} WHERE {} LIMIT 2", conditions(&plan.key, 1))).map_err(sqlite_error)?;
    let (meta, rows, _) = read_rows(&mut stmt, &key, 2, 0)?;
    let names: Vec<String> = meta.iter().map(|m| m.name.clone()).collect();
    editing::check_current(plan, &names, &rows)?;

    // 2. Escribe y devuelve la fila como quedó.
    let set: Vec<String> = plan.set.iter().enumerate().map(|(i, (c, _))| format!("{} = ?{}", ident(c), i + 1)).collect();
    let mut params: Vec<&dyn ToSql> = plan.set.iter().map(|(_, v)| v as &dyn ToSql).collect();
    params.extend(key);
    let sql = format!("UPDATE {from} SET {} WHERE {} RETURNING *", set.join(", "), conditions(&plan.key, plan.set.len() + 1));
    let mut stmt = c.prepare(&sql).map_err(sqlite_error)?;
    let (meta, mut rows, _) = read_rows(&mut stmt, &params, u64::MAX, 0)?;
    editing::check_updated(rows.len())?;
    Ok((meta, rows.remove(0)))
}
