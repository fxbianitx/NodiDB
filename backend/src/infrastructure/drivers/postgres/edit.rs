//! Edición de filas en PostgreSQL. Los valores viajan como texto y se convierten al tipo de la columna con
//! `CAST($n::text AS tipo)` (tipo sin modificadores: así un texto demasiado largo da error y no se recorta).

use std::time::Instant;

use tokio_postgres::types::ToSql;
use tokio_postgres::{Client, Transaction};

use super::errors::missing_table;
use super::catalog::{ident, literal};
use super::errors::pg_error;
use super::values::{columns_meta, row_values};
use crate::modules::editing::dtos::{AccessReason, ConnectionAccess, InputKind, SavedRow, TableAccess, UpdateRowsRequest, UpdateRowsResult};
use crate::modules::editing::{self, options, EditColumn, EditableTable, InsertPlan, Plan, Step};
use crate::modules::query::cells::Cells;
use crate::modules::shared::errors::AppError;

/// Si el servidor no deja esperar más por una fila bloqueada por otra transacción.
const LOCK_TIMEOUT: &str = "5s";

pub async fn connection_access(c: &Client, read_only_setting: bool) -> Result<ConnectionAccess, AppError> {
    let row = c
        .query_one("SELECT current_user::text, pg_is_in_recovery(), current_setting('transaction_read_only')", &[])
        .await
        .map_err(pg_error)?;
    let user: Option<String> = row.get(0);
    Ok(if read_only_setting {
        ConnectionAccess::blocked(AccessReason::ReadOnlySetting, user)
    } else if row.get::<_, bool>(1) {
        ConnectionAccess::blocked(AccessReason::Replica, user)
    } else if row.get::<_, String>(2) == "on" {
        // `default_transaction_read_only` del usuario o de la base.
        ConnectionAccess::blocked(AccessReason::ReadOnlyServer, user)
    } else {
        ConnectionAccess::writable(user)
    })
}

/// Columnas con su tipo base (para el CAST), o `None` si la tabla no existe.
pub async fn table(c: &Client, schema: &str, table: &str) -> Result<Option<(EditableTable, Vec<String>)>, AppError> {
    let rows = c
        .query(
            "SELECT c.relkind::text, a.attname::text, format_type(a.atttypid, NULL),
                    COALESCE(a.attnum = ANY(pk.conkey), false),
                    -- Generadas e IDENTITY ALWAYS no se escriben (vía JSON: las columnas no existen antes de PG 12/10).
                    COALESCE(to_jsonb(a) ->> 'attgenerated', '') NOT IN ('', ' ') OR COALESCE(to_jsonb(a) ->> 'attidentity', '') = 'a',
                    t.typcategory::text, t.typname::text,
                    has_column_privilege(c.oid, a.attnum, 'UPDATE'),
                    NOT a.attnotnull,
                    (SELECT array_agg(e.enumlabel::text ORDER BY e.enumsortorder) FROM pg_enum e WHERE e.enumtypid = a.atttypid),
                    -- CHECK que solo tratan esta columna (p. ej. `estado IN ('a', 'b')`).
                    (SELECT array_agg(pg_get_constraintdef(k.oid)) FROM pg_constraint k
                      WHERE k.conrelid = c.oid AND k.contype = 'c' AND k.conkey = ARRAY[a.attnum]),
                    -- Con DEFAULT, IDENTITY o generada: se puede omitir al añadir una fila.
                    a.atthasdef OR COALESCE(to_jsonb(a) ->> 'attidentity', '') <> '',
                    has_column_privilege(c.oid, a.attnum, 'INSERT'),
                    has_table_privilege(c.oid, 'INSERT'),
                    has_table_privilege(c.oid, 'DELETE')
             FROM pg_class c
             JOIN pg_namespace n ON n.oid = c.relnamespace
             JOIN pg_attribute a ON a.attrelid = c.oid AND a.attnum > 0 AND NOT a.attisdropped
             JOIN pg_type t ON t.oid = a.atttypid
             LEFT JOIN pg_constraint pk ON pk.conrelid = c.oid AND pk.contype = 'p'
             WHERE n.nspname = $1 AND c.relname = $2
             ORDER BY a.attnum",
            &[&schema, &table],
        )
        .await
        .map_err(pg_error)?;
    let Some(first) = rows.first() else { return Ok(None) };
    let kind: String = first.get(0);
    let mut columns = Vec::new();
    let mut types = Vec::new();
    for r in &rows {
        let category: String = r.get(5);
        let type_name: String = r.get(6);
        // Arrays y binario se muestran resumidos o como JSON: no se pueden escribir tal cual.
        let plain = category != "A" && type_name != "bytea";
        let data_type: String = r.get(2);
        let col = EditColumn {
            key: r.get(3),
            key_supported: plain && !matches!(type_name.as_str(), "json" | "xml"),
            writable: plain && !r.get::<_, bool>(4),
            can_update: r.get(7),
            can_insert: r.get(12),
            has_default: r.get(11),
            nullable: r.get(8),
            ..EditColumn::new(r.get::<_, String>(1), &data_type)
        };
        let enum_labels: Option<Vec<String>> = r.get(9);
        let checks: Option<Vec<String>> = r.get(10);
        let opts = enum_labels
            .or_else(|| checks.unwrap_or_default().iter().find_map(|k| options::check_in_list(k, &col.name)))
            .or_else(|| (col.input == InputKind::Boolean).then(|| vec!["true".into(), "false".into()]));
        columns.push(col.with_options(opts));
        // Sin longitud, `character` y `bit` son de UNA posición y el CAST recortaría el valor: estos no tienen tope,
        // y es la propia columna la que rechaza lo que no cabe.
        types.push(match type_name.as_str() {
            "bpchar" => "bpchar".to_string(),
            "bit" => "varbit".to_string(),
            _ => data_type,
        });
    }
    // r = tabla, p = tabla particionada.
    let mut t = EditableTable::new(matches!(kind.as_str(), "r" | "p"), columns);
    t.can_insert = first.get(13);
    t.can_delete = first.get(14);
    Ok(Some((t, types)))
}

pub async fn table_access(c: &Client, read_only_setting: bool, schema: &str, name: &str) -> Result<TableAccess, AppError> {
    let conn = connection_access(c, read_only_setting).await?;
    match table(c, schema, name).await? {
        Some((t, _)) => Ok(editing::access(&conn, &t)),
        None => Err(missing_table(schema, name)),
    }
}

/// `"col" = CAST($n::text AS tipo)` para cada par, numerando desde `first`.
fn conditions(pairs: &[(String, String)], types: &(dyn Fn(&str) -> String + Sync), first: usize) -> String {
    pairs
        .iter()
        .enumerate()
        .map(|(i, (c, _))| format!("{} = CAST(${}::text AS {})", ident(c), first + i, types(c)))
        .collect::<Vec<_>>()
        .join(" AND ")
}

pub async fn update_rows(c: &mut Client, read_only_setting: bool, timeout_sec: u64, req: &UpdateRowsRequest) -> Result<UpdateRowsResult, AppError> {
    let conn = connection_access(c, read_only_setting).await?;
    let (t, types) = table(c, &req.schema, &req.table).await?.ok_or_else(|| missing_table(&req.schema, &req.table))?;
    let batch = editing::batch(req, &t, &editing::access(&conn, &t))?;
    let from = format!("{}.{}", ident(&req.schema), ident(&req.table));
    let statements = batch.statements(&from, req, "DEFAULT VALUES", ident, literal);
    if req.dry_run {
        return Ok(UpdateRowsResult { statements, rows: Vec::new(), inserted: 0, deleted: 0, duration_ms: 0 });
    }
    let type_of = |name: &str| t.columns.iter().position(|c| c.name == name).map(|i| types[i].clone()).unwrap_or_else(|| "text".into());
    let started = Instant::now();
    // Si una fila falla, la transacción se deshace al soltarla: no se guarda ninguna.
    let tx = c.transaction().await.map_err(pg_error)?;
    tx.batch_execute(&format!("SET LOCAL statement_timeout = {}; SET LOCAL lock_timeout = '{LOCK_TIMEOUT}'", timeout_sec * 1000))
        .await
        .map_err(pg_error)?;
    let mut rows = Vec::with_capacity(batch.updates.len());
    for (i, step) in batch.steps() {
        let done = match step {
            Step::Delete(key) => delete(&tx, &from, key, &type_of).await,
            Step::Update(plan) => write(&tx, &from, plan, &type_of).await.map(|(columns, row)| rows.push(SavedRow { columns, row })),
            Step::Insert(plan) => insert(&tx, &from, plan, &type_of).await,
        };
        done.map_err(|e| e.with_row(i))?;
    }
    tx.commit().await.map_err(pg_error)?;
    let (inserted, deleted) = (batch.inserts.len(), batch.deletes.len());
    Ok(UpdateRowsResult { statements, rows, inserted, deleted, duration_ms: started.elapsed().as_millis() as u64 })
}

async fn delete(tx: &Transaction<'_>, from: &str, key: &[(String, String)], type_of: &(dyn Fn(&str) -> String + Sync)) -> Result<(), AppError> {
    let values: Vec<Option<String>> = key.iter().map(|(_, v)| Some(v.clone())).collect();
    let n = tx.execute(&format!("DELETE FROM {from} WHERE {}", conditions(key, type_of, 1)), &refs(&values)).await.map_err(pg_error)?;
    editing::check_deleted(n as usize)
}

async fn insert(tx: &Transaction<'_>, from: &str, plan: &InsertPlan, type_of: &(dyn Fn(&str) -> String + Sync)) -> Result<(), AppError> {
    let sql = if plan.values.is_empty() {
        format!("INSERT INTO {from} DEFAULT VALUES")
    } else {
        let cols: Vec<String> = plan.values.iter().map(|(c, _)| ident(c)).collect();
        let vals: Vec<String> = plan.values.iter().enumerate().map(|(i, (c, _))| format!("CAST(${}::text AS {})", i + 1, type_of(c))).collect();
        format!("INSERT INTO {from} ({}) VALUES ({})", cols.join(", "), vals.join(", "))
    };
    let values: Vec<Option<String>> = plan.values.iter().map(|(_, v)| v.clone()).collect();
    let n = tx.execute(&sql, &refs(&values)).await.map_err(pg_error)?;
    editing::check_inserted(n as usize)
}

type Row = (Vec<crate::modules::query::dtos::ColumnMeta>, Vec<serde_json::Value>);

async fn write(tx: &Transaction<'_>, from: &str, plan: &Plan, type_of: &(dyn Fn(&str) -> String + Sync)) -> Result<Row, AppError> {
    // 1. Bloquea la fila y comprueba que sigue como la vio el usuario.
    let key: Vec<Option<String>> = plan.key.iter().map(|(_, v)| Some(v.clone())).collect();
    let locked = tx
        .query(&format!("SELECT * FROM {from} WHERE {} LIMIT 2 FOR UPDATE", conditions(&plan.key, type_of, 1)), &refs(&key))
        .await
        .map_err(pg_error)?;
    let names: Vec<String> = locked.first().map(|r| r.columns().iter().map(|c| c.name().to_string()).collect()).unwrap_or_default();
    let values: Vec<Vec<serde_json::Value>> = locked.iter().map(|r| row_values(r, &mut Cells::shown())).collect();
    editing::check_current(plan, &names, &values)?;

    // 2. Escribe y devuelve la fila como quedó.
    let set: Vec<String> = plan
        .set
        .iter()
        .enumerate()
        .map(|(i, (c, _))| format!("{} = CAST(${}::text AS {})", ident(c), i + 1, type_of(c)))
        .collect();
    let mut params: Vec<Option<String>> = plan.set.iter().map(|(_, v)| v.clone()).collect();
    params.extend(key);
    let sql = format!("UPDATE {from} SET {} WHERE {} RETURNING *", set.join(", "), conditions(&plan.key, type_of, plan.set.len() + 1));
    let updated = tx.query(&sql, &refs(&params)).await.map_err(pg_error)?;
    editing::check_updated(updated.len())?;
    Ok((columns_meta(updated[0].columns()), row_values(&updated[0], &mut Cells::shown())))
}

fn refs(params: &[Option<String>]) -> Vec<&(dyn ToSql + Sync)> {
    params.iter().map(|p| p as &(dyn ToSql + Sync)).collect()
}
