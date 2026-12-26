//! Edición de filas en SQL Server. Cada valor va como parámetro de texto convertido al tipo declarado de la
//! columna (`CAST(@P1 AS nvarchar(50))`); las fechas `datetime` pasan por `datetime2`, que lee el formato
//! ISO igual con cualquier idioma del servidor (`datetime` dependería de `DATEFORMAT`).

use std::collections::HashMap;
use std::time::Instant;

use serde_json::Value;
use tiberius::ToSql;

use super::catalog::{ident, literal, not_found, OBJECT, TYPE_JOINS, TYPE_SQL};
use super::errors::ms_error;
use super::values::select_list;
use super::{flag, opt_text, query_meta, rows, text, Client};
use crate::modules::editing::dtos::{AccessReason, ConnectionAccess, InputKind, SavedRow, TableAccess, UpdateRowsRequest, UpdateRowsResult};
use crate::modules::editing::{self, options, EditColumn, EditableTable, InsertPlan, Plan, Step};
use crate::modules::query::dtos::ColumnMeta;
use crate::modules::shared::errors::AppError;

/// Tipos que la tabla muestra resumidos («(binario N B)») o que no se pueden escribir como texto.
const OPAQUE_TYPES: &[&str] = &["binary", "varbinary", "image", "timestamp", "rowversion", "geography", "geometry", "hierarchyid", "sql_variant"];
/// No se pueden comparar con `=`: no sirven para encontrar la fila.
const NOT_COMPARABLE: &[&str] = &["text", "ntext", "xml"];
/// Espera máxima por un bloqueo (ms): si otra sesión tiene la fila, se avisa en vez de quedarse esperando.
const LOCK_TIMEOUT_MS: u32 = 5000;

pub async fn connection_access(c: &mut Client, engine: &str, read_only_setting: bool) -> Result<ConnectionAccess, AppError> {
    let r = rows(
        c,
        engine,
        "SELECT SUSER_SNAME(), CAST(DATABASEPROPERTYEX(DB_NAME(), 'Updateability') AS nvarchar(20)),
                CAST(DATABASEPROPERTYEX(DB_NAME(), 'Status') AS nvarchar(20))",
        &[],
    )
    .await?;
    let row = r.first();
    let user = row.and_then(|r| opt_text(&r[0]));
    let updateability = row.map(|r| text(&r[1])).unwrap_or_default();
    Ok(if read_only_setting {
        ConnectionAccess::blocked(AccessReason::ReadOnlySetting, user)
    } else if updateability.eq_ignore_ascii_case("READ_ONLY") {
        // Base de solo lectura o réplica secundaria legible.
        ConnectionAccess::blocked(AccessReason::ReadOnlyServer, user)
    } else {
        ConnectionAccess::writable(user)
    })
}

/// Tabla, columnas y permisos efectivos del usuario (`HAS_PERMS_BY_NAME` por columna, que tiene en cuenta
/// roles, esquema y DENY). También guarda el tipo declarado de cada columna para convertir los valores.
pub async fn table(c: &mut Client, engine: &str, schema: &str, table: &str) -> Result<Option<(EditableTable, HashMap<String, String>)>, AppError> {
    let sql = format!(
        "SELECT o.type, c.name, LOWER(COALESCE(bt.name, t.name)), {TYPE_SQL},
                CASE WHEN pk.column_id IS NULL THEN 0 ELSE 1 END, c.is_identity, c.is_computed, c.is_nullable, t.is_assembly_type,
                HAS_PERMS_BY_NAME(QUOTENAME(@P1) + '.' + QUOTENAME(@P2), 'OBJECT', 'UPDATE', c.name, 'COLUMN'),
                CASE WHEN c.default_object_id <> 0 OR c.is_identity = 1 OR c.is_computed = 1
                          OR LOWER(t.name) IN ('timestamp', 'rowversion') THEN 1 ELSE 0 END,
                HAS_PERMS_BY_NAME(QUOTENAME(@P1) + '.' + QUOTENAME(@P2), 'OBJECT', 'INSERT'),
                HAS_PERMS_BY_NAME(QUOTENAME(@P1) + '.' + QUOTENAME(@P2), 'OBJECT', 'DELETE')
           FROM sys.objects o
           JOIN sys.columns c ON c.object_id = o.object_id
           {TYPE_JOINS}
           LEFT JOIN (SELECT ic.object_id, ic.column_id FROM sys.indexes i
                        JOIN sys.index_columns ic ON ic.object_id = i.object_id AND ic.index_id = i.index_id
                       WHERE i.is_primary_key = 1) pk ON pk.object_id = c.object_id AND pk.column_id = c.column_id
          WHERE o.object_id = {OBJECT}
          ORDER BY c.column_id"
    );
    let list = rows(c, engine, &sql, &[schema, table]).await?;
    let Some(first) = list.first() else { return Ok(None) };
    let is_table = text(&first[0]).trim() == "U";
    let checks: Vec<String> = rows(c, engine, &format!("SELECT definition FROM sys.check_constraints WHERE parent_object_id = {OBJECT}"), &[schema, table])
        .await
        .map(|r| r.iter().map(|x| text(&x[0])).collect())
        .unwrap_or_default();
    let mut types = HashMap::new();
    let columns = list
        .iter()
        .map(|r| {
            let (name, base, full) = (text(&r[1]), text(&r[2]), text(&r[3]));
            let plain = !OPAQUE_TYPES.contains(&base.as_str()) && !flag(&r[8]);
            let mut col = EditColumn {
                key: flag(&r[4]),
                key_supported: plain && !NOT_COMPARABLE.contains(&base.as_str()),
                writable: plain && !flag(&r[5]) && !flag(&r[6]),
                // NULL: el permiso no se pudo comprobar; decide el servidor.
                can_update: r[9].is_null() || flag(&r[9]),
                // IDENTITY no se puede dar al añadir (haría falta IDENTITY_INSERT): `writable` ya lo excluye.
                has_default: flag(&r[10]),
                nullable: flag(&r[7]),
                ..EditColumn::new(name.clone(), &base)
            };
            col.input = input_kind(&base, col.input);
            let opts = if base == "bit" {
                Some(vec!["true".into(), "false".into()])
            } else {
                checks.iter().find_map(|k| options::check_or_equals(k, &name))
            };
            types.insert(name, full);
            col.with_options(opts)
        })
        .collect();
    let mut t = EditableTable::new(is_table, columns);
    t.can_insert = first[11].is_null() || flag(&first[11]);
    t.can_delete = first[12].is_null() || flag(&first[12]);
    Ok(Some((t, types)))
}

/// Tipos propios de SQL Server que el reparto general no conoce.
fn input_kind(base: &str, general: InputKind) -> InputKind {
    match base {
        "datetimeoffset" => InputKind::DateTimeTz,
        "datetime" | "datetime2" | "smalldatetime" => InputKind::DateTime,
        "money" | "smallmoney" => InputKind::Number,
        "bit" => InputKind::Boolean,
        _ => general,
    }
}

pub async fn table_access(c: &mut Client, engine: &str, read_only_setting: bool, schema: &str, name: &str) -> Result<TableAccess, AppError> {
    let conn = connection_access(c, engine, read_only_setting).await?;
    match table(c, engine, schema, name).await? {
        Some((t, _)) => Ok(editing::access(&conn, &t)),
        None => Err(not_found(engine, schema, name)),
    }
}

/// `@Pn` convertido al tipo de la columna.
fn cast(param: usize, full_type: &str) -> String {
    let base = full_type.split('(').next().unwrap_or(full_type);
    if matches!(base, "datetime" | "smalldatetime") {
        format!("CAST(CAST(@P{param} AS datetime2) AS {full_type})")
    } else {
        format!("CAST(@P{param} AS {full_type})")
    }
}

/// `[a] = CAST(@P3 AS int) AND …`, numerando desde `first`.
fn conditions(pairs: &[(String, String)], types: &HashMap<String, String>, first: usize) -> String {
    pairs
        .iter()
        .enumerate()
        .map(|(i, (c, _))| format!("{} = {}", ident(c), cast(first + i, types.get(c).map(String::as_str).unwrap_or("nvarchar(max)"))))
        .collect::<Vec<_>>()
        .join(" AND ")
}

pub async fn update_rows(c: &mut Client, engine: &str, read_only_setting: bool, req: &UpdateRowsRequest) -> Result<UpdateRowsResult, AppError> {
    let conn = connection_access(c, engine, read_only_setting).await?;
    let (t, types) = table(c, engine, &req.schema, &req.table).await?.ok_or_else(|| not_found(engine, &req.schema, &req.table))?;
    let batch = editing::batch(req, &t, &editing::access(&conn, &t))?;
    let from = format!("{}.{}", ident(&req.schema), ident(&req.table));
    let statements = batch.statements(&from, req, "DEFAULT VALUES", ident, literal);
    if req.dry_run {
        return Ok(UpdateRowsResult { statements, rows: Vec::new(), inserted: 0, deleted: 0, duration_ms: 0 });
    }
    // La misma lectura que el visor, para comparar la fila con lo que se vio.
    let list = select_list(t.columns.iter().map(|c| (c.name.as_str(), types.get(&c.name).map(String::as_str).unwrap_or(""))));
    let started = Instant::now();
    let fail = |e| ms_error(engine, e);
    c.simple_query(format!("SET LOCK_TIMEOUT {LOCK_TIMEOUT_MS}")).await.map_err(fail)?.into_results().await.map_err(fail)?;
    c.begin_transaction().await.map_err(fail)?;
    let mut rows = Vec::with_capacity(batch.updates.len());
    for (i, step) in batch.steps() {
        let done = match step {
            Step::Delete(key) => delete(c, engine, &from, key, &types).await,
            Step::Update(plan) => write(c, engine, &from, &list, plan, &types).await.map(|(columns, row)| rows.push(SavedRow { columns, row })),
            Step::Insert(plan) => insert(c, engine, &from, plan, &types).await,
        };
        if let Err(e) = done {
            // Nada se guarda si un paso falla.
            let _ = c.rollback_transaction().await;
            return Err(e.with_row(i));
        }
    }
    c.commit_transaction().await.map_err(fail)?;
    let (inserted, deleted) = (batch.inserts.len(), batch.deletes.len());
    Ok(UpdateRowsResult { statements, rows, inserted, deleted, duration_ms: started.elapsed().as_millis() as u64 })
}

/// Bloquea la fila y comprueba que existe y es única antes de borrarla: el recuento del DELETE no sirve
/// (triggers, `SET NOCOUNT ON`).
async fn delete(c: &mut Client, engine: &str, from: &str, key: &[(String, String)], types: &HashMap<String, String>) -> Result<(), AppError> {
    let lock = format!("SELECT TOP 2 * FROM {from} WITH (UPDLOCK, HOLDLOCK, ROWLOCK) WHERE {}", conditions(key, types, 1));
    let (_, found) = select(c, engine, &lock, key).await?;
    editing::check_deleted(found.len())?;
    let values: Vec<Option<String>> = key.iter().map(|(_, v)| Some(v.clone())).collect();
    exec(c, engine, &format!("DELETE FROM {from} WHERE {}", conditions(key, types, 1)), &values).await
}

/// Los errores (clave repetida, NOT NULL, FK…) llegan del servidor; el recuento no se usa (triggers, NOCOUNT).
async fn insert(c: &mut Client, engine: &str, from: &str, plan: &InsertPlan, types: &HashMap<String, String>) -> Result<(), AppError> {
    let sql = if plan.values.is_empty() {
        format!("INSERT INTO {from} DEFAULT VALUES")
    } else {
        let cols: Vec<String> = plan.values.iter().map(|(c, _)| ident(c)).collect();
        let vals: Vec<String> =
            plan.values.iter().enumerate().map(|(i, (c, _))| cast(i + 1, types.get(c).map(String::as_str).unwrap_or("nvarchar(max)"))).collect();
        format!("INSERT INTO {from} ({}) VALUES ({})", cols.join(", "), vals.join(", "))
    };
    let values: Vec<Option<String>> = plan.values.iter().map(|(_, v)| v.clone()).collect();
    exec(c, engine, &sql, &values).await
}

async fn exec(c: &mut Client, engine: &str, sql: &str, values: &[Option<String>]) -> Result<(), AppError> {
    let params: Vec<&dyn ToSql> = values.iter().map(|v| v as &dyn ToSql).collect();
    c.execute(sql, &params).await.map_err(|e| ms_error(engine, e))?;
    Ok(())
}

async fn select(c: &mut Client, engine: &str, sql: &str, key: &[(String, String)]) -> Result<(Vec<ColumnMeta>, Vec<Vec<Value>>), AppError> {
    let values: Vec<&str> = key.iter().map(|(_, v)| v.as_str()).collect();
    query_meta(c, engine, sql, &values).await
}

async fn write(c: &mut Client, engine: &str, from: &str, list: &str, plan: &Plan, types: &HashMap<String, String>) -> Result<(Vec<ColumnMeta>, Vec<Value>), AppError> {
    // 1. Bloquea la fila (hasta el final de la transacción) y comprueba que sigue como la vio el usuario.
    let lock = format!("SELECT TOP 2 {list} FROM {from} WITH (UPDLOCK, HOLDLOCK, ROWLOCK) WHERE {}", conditions(&plan.key, types, 1));
    let (meta, current) = select(c, engine, &lock, &plan.key).await?;
    let names: Vec<String> = meta.iter().map(|m| m.name.clone()).collect();
    editing::check_current(plan, &names, &current)?;

    // 2. Escribe y relee por la clave nueva (puede haber cambiado). El recuento del UPDATE no sirve: incluye
    //    las filas de los triggers y desaparece con `SET NOCOUNT ON`. La fila ya está bloqueada y es única.
    let type_of = |c: &str| types.get(c).map(String::as_str).unwrap_or("nvarchar(max)").to_string();
    let set: Vec<String> = plan.set.iter().enumerate().map(|(i, (c, _))| format!("{} = {}", ident(c), cast(i + 1, &type_of(c)))).collect();
    let values: Vec<Option<String>> = plan.set.iter().map(|(_, v)| v.clone()).chain(plan.key.iter().map(|(_, v)| Some(v.clone()))).collect();
    let update = format!("UPDATE {from} SET {} WHERE {}", set.join(", "), conditions(&plan.key, types, plan.set.len() + 1));
    exec(c, engine, &update, &values).await?;
    let reread = format!("SELECT TOP 2 {list} FROM {from} WHERE {}", conditions(&plan.new_key, types, 1));
    let (meta, mut after) = select(c, engine, &reread, &plan.new_key).await?;
    editing::check_updated(after.len())?;
    Ok((meta, after.remove(0)))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn convierte_cada_parametro_a_su_tipo() {
        assert_eq!(cast(1, "nvarchar(50)"), "CAST(@P1 AS nvarchar(50))");
        assert_eq!(cast(2, "datetime"), "CAST(CAST(@P2 AS datetime2) AS datetime)");
        let types = HashMap::from([("id".to_string(), "int".to_string()), ("k".to_string(), "uniqueidentifier".to_string())]);
        let key = [("id".to_string(), "1".to_string()), ("k".to_string(), "x".to_string())];
        assert_eq!(conditions(&key, &types, 3), "[id] = CAST(@P3 AS int) AND [k] = CAST(@P4 AS uniqueidentifier)");
        assert_eq!(input_kind("datetimeoffset", InputKind::DateTime), InputKind::DateTimeTz);
    }
}
