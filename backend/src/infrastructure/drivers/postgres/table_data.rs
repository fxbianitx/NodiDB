//! Visor de tabla: SELECT con filtros, orden y paginación. Identificadores citados y valores como
//! parámetros enlazados (nunca concatenados). La consulta que se muestra lleva los valores escritos.

use std::time::Instant;

use futures_util::TryStreamExt;
use tokio_postgres::types::ToSql;
use tokio_postgres::Client;

use super::errors::missing_table;
use super::catalog::{self, ident, literal};
use super::errors::pg_error;
use super::run::readable;
use super::values::{columns_meta, row_values};
use crate::modules::explorer::dtos::ColumnInfo;
use crate::modules::query::ordering::{order_clause, order_terms};
use crate::modules::query::cells::Cells;
use crate::modules::query::dtos::{QueryResult, TableDataRequest, TableDataResponse, TableFilter};
use crate::modules::query::totals::{count_sql, RowTotal, COUNT_CAP};
use crate::modules::shared::errors::AppError;
use crate::modules::shared::i18n::t;

struct Where {
    sql: String,
    shown: String,
    params: Vec<String>,
}

/// Siempre en una transacción de solo lectura, también en una conexión que escribe: la condición libre
/// (`raw_where`, escrita a mano o propuesta por un agente) puede llamar a una función que modifique datos.
/// Dentro de ella ya no se puede pasar a `READ WRITE`: PostgreSQL solo lo admite antes de la primera consulta.
pub async fn table_data(client: &mut Client, req: &TableDataRequest) -> Result<TableDataResponse, AppError> {
    let tx = client.build_transaction().read_only(true).start().await.map_err(pg_error)?;
    let page = read(tx.client(), req).await?;
    tx.commit().await.map_err(pg_error)?;
    Ok(page)
}

async fn read(client: &Client, req: &TableDataRequest) -> Result<TableDataResponse, AppError> {
    let columns = catalog::columns(client, &req.schema, &req.table).await?;
    if columns.is_empty() {
        return Err(missing_table(&req.schema, &req.table));
    }
    let from = format!("{}.{}", ident(&req.schema), ident(&req.table));
    let w = build_where(req, &columns)?;
    if let Some(o) = &req.order_by {
        find(&columns, &o.column)?;
    }
    // Clave primaria por defecto y como desempate; sin clave no hay columna estable (ctid cambia al actualizar).
    let order = order_clause(&order_terms(req.order_by.as_ref(), &columns, None), ident);
    let page = format!(" LIMIT {} OFFSET {}", req.limit, req.offset);
    let sql = format!("SELECT * FROM {from}{}{order}{page}", w.sql);
    let full = format!("SELECT *\nFROM {from}{}{order}", w.shown.replace(" WHERE ", "\nWHERE ").replace(" ORDER BY ", "\nORDER BY "));
    let shown = format!("{full}{page}");

    let started = Instant::now();
    let stmt = client.prepare(&sql).await.map_err(pg_error)?;
    let meta = columns_meta(stmt.columns());
    let (stmt, _) = readable(client, stmt, &sql).await.map_err(pg_error)?;
    let mut rows = Vec::new();
    {
        let mut cells = Cells::shown();
        let fetched = client.query_raw(&stmt, &w.params).await.map_err(pg_error)?;
        tokio::pin!(fetched);
        while let Some(row) = fetched.try_next().await.map_err(pg_error)? {
            rows.push(row_values(&row, &mut cells));
        }
    }
    let duration_ms = started.elapsed().as_millis() as u64;

    Ok(TableDataResponse {
        result: QueryResult {
            columns: meta,
            rows,
            rows_affected: None,
            duration_ms,
            truncated: false,
            statement: shown,
            messages: Vec::new(),
        },
        export_statement: full,
    })
}

/// Total de filas, también en una transacción de solo lectura (ver `table_data`).
pub async fn table_count(client: &mut Client, req: &TableDataRequest, cap: Option<i64>) -> Result<RowTotal, AppError> {
    let tx = client.build_transaction().read_only(true).start().await.map_err(pg_error)?;
    let columns = catalog::columns(tx.client(), &req.schema, &req.table).await?;
    if columns.is_empty() {
        return Err(missing_table(&req.schema, &req.table));
    }
    let w = build_where(req, &columns)?;
    if w.sql.is_empty() && cap.is_some() {
        let estimate = catalog::estimated_rows(tx.client(), &req.schema, &req.table).await?;
        if estimate >= COUNT_CAP {
            return Ok(RowTotal::estimate(estimate));
        }
    }
    let params: Vec<&(dyn ToSql + Sync)> = w.params.iter().map(|p| p as &(dyn ToSql + Sync)).collect();
    let sql = count_sql(&format!("{}.{}{}", ident(&req.schema), ident(&req.table), w.sql), cap);
    let row = tx.query_one(&sql, &params).await.map_err(pg_error)?;
    tx.commit().await.map_err(pg_error)?;
    Ok(RowTotal::counted(row.get(0), cap))
}

fn find<'a>(columns: &'a [ColumnInfo], name: &str) -> Result<&'a ColumnInfo, AppError> {
    columns
        .iter()
        .find(|c| c.name == name)
        .ok_or_else(|| AppError::new(format!("column \"{name}\" does not exist")).with_code("42703"))
}

fn build_where(req: &TableDataRequest, columns: &[ColumnInfo]) -> Result<Where, AppError> {
    if let Some(raw) = req.raw_where.as_deref().map(str::trim).filter(|s| !s.is_empty()) {
        let clause = format!(" WHERE ({raw})");
        return Ok(Where { sql: clause.clone(), shown: clause, params: Vec::new() });
    }
    let mut params = Vec::new();
    let mut sql = Vec::new();
    let mut shown = Vec::new();
    for f in &req.filters {
        let (s, v) = condition(f, find(columns, &f.column)?, &mut params)?;
        sql.push(s);
        shown.push(v);
    }
    if sql.is_empty() {
        return Ok(Where { sql: String::new(), shown: String::new(), params });
    }
    Ok(Where { sql: format!(" WHERE {}", sql.join(" AND ")), shown: format!(" WHERE {}", shown.join(" AND ")), params })
}

/// Una condición: (SQL con `$n`, SQL para mostrar con el valor escrito).
fn condition(f: &TableFilter, col: &ColumnInfo, params: &mut Vec<String>) -> Result<(String, String), AppError> {
    let q = ident(&col.name);
    let ty = &col.data_type;
    let mut bind = |value: &str, cast: bool| -> (String, String) {
        params.push(value.to_string());
        let n = params.len();
        if cast {
            // `::text` primero: así el parámetro es texto y PostgreSQL hace la conversión al tipo de la columna.
            (format!("${n}::text::{ty}"), format!("{}::{ty}", literal(value)))
        } else {
            (format!("${n}::text"), literal(value))
        }
    };
    Ok(match f.operator.as_str() {
        op @ ("=" | "<>" | ">" | "<" | ">=" | "<=") => {
            let (p, v) = bind(&f.value, true);
            (format!("{q} {op} {p}"), format!("{q} {op} {v}"))
        }
        op @ ("LIKE" | "ILIKE") => {
            let (p, v) = bind(&f.value, false);
            (format!("{q}::text {op} {p}"), format!("{q}::text {op} {v}"))
        }
        op @ ("IN" | "NOT IN") => {
            let items: Vec<(String, String)> =
                f.value.split(',').map(str::trim).filter(|s| !s.is_empty()).map(|s| bind(s, true)).collect();
            if items.is_empty() {
                return Err(AppError::new(t!("driver.theFilterOnNeedsAtLeast", op = op, name = col.name)).with_code("VALIDATION"));
            }
            let (ps, vs): (Vec<_>, Vec<_>) = items.into_iter().unzip();
            (format!("{q} {op} ({})", ps.join(", ")), format!("{q} {op} ({})", vs.join(", ")))
        }
        op @ ("IS NULL" | "IS NOT NULL") => (format!("{q} {op}"), format!("{q} {op}")),
        "BETWEEN" => {
            let (p1, v1) = bind(&f.value, true);
            let (p2, v2) = bind(f.value2.as_deref().unwrap_or(""), true);
            (format!("{q} BETWEEN {p1} AND {p2}"), format!("{q} BETWEEN {v1} AND {v2}"))
        }
        other => return Err(AppError::new(t!("driver.unsupportedFilterOperator", other = other)).with_code("VALIDATION")),
    })
}
