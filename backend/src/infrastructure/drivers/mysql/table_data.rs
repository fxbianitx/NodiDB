//! Visor de tabla en MySQL: SELECT con filtros, orden y paginación. Identificadores citados y valores
//! como parámetros enlazados (`?`, nunca concatenados). La consulta que se muestra lleva los valores escritos.

use std::time::Instant;

use mysql_async::prelude::Queryable;
use mysql_async::{Conn, Params, Value as My};
use serde_json::Value;

use super::catalog::{self, ident, literal};
use super::config::Flavor;
use super::errors::{db_message, my_error};
use crate::modules::shared::db_message::Severity;
use super::values::{columns_meta, row_values};
use crate::modules::explorer::dtos::ColumnInfo;
use crate::modules::query::cells::Cells;
use crate::modules::query::dtos::{ColumnMeta, QueryResult, TableDataRequest, TableDataResponse, TableFilter};
use crate::modules::query::ordering::{order_clause, order_terms};
use crate::modules::query::totals::{count_sql, RowTotal, COUNT_CAP};
use crate::modules::shared::errors::AppError;
use crate::modules::shared::i18n::t;

struct Where {
    sql: String,
    shown: String,
    params: Vec<String>,
}

fn params(values: &[String]) -> Params {
    if values.is_empty() {
        Params::Empty
    } else {
        Params::Positional(values.iter().map(|v| My::from(v.as_str())).collect())
    }
}

/// La página y el recuento se leen en una transacción de SOLO LECTURA que se deshace al terminar: la condición
/// libre (`raw_where`, escrita por el usuario o por un agente de IA con `open_table`) puede llamar a funciones
/// propias que escriben y no debe escribir nunca, ni en conexiones de lectura y escritura. El visor solo lee.
pub async fn table_data(c: &mut Conn, engine: &str, flavor: Flavor, req: &TableDataRequest) -> Result<TableDataResponse, AppError> {
    let columns = catalog::columns(c, engine, &req.schema, &req.table).await?;
    if columns.is_empty() {
        return Err(catalog::not_found(engine, &req.schema, &req.table));
    }
    let from = format!("{}.{}", ident(&req.schema), ident(&req.table));
    let w = build_where(engine, req, &columns)?;
    if let Some(o) = &req.order_by {
        find(engine, &columns, &o.column)?;
    }
    // Clave primaria por defecto y como desempate (sin clave, el orden lo decide el servidor).
    let order = order_clause(&order_terms(req.order_by.as_ref(), &columns, None), ident);
    let page = format!(" LIMIT {} OFFSET {}", req.limit, req.offset);
    let sql = format!("SELECT * FROM {from}{}{order}{page}", w.sql);
    let full = format!("SELECT *\nFROM {from}{}{order}", w.shown.replace(" WHERE ", "\nWHERE ").replace(" ORDER BY ", "\nORDER BY "));
    let shown = format!("{full}{page}");

    c.query_drop(flavor.read_only_tx()).await.map_err(|e| my_error(engine, e))?;
    let read = read_page(c, engine, &sql, &w).await;
    let _ = c.query_drop("ROLLBACK").await;
    let (meta, rows, duration_ms) = read?;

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

/// (columnas, filas, duración en ms).
type Page = (Vec<ColumnMeta>, Vec<Vec<Value>>, u64);

async fn read_page(c: &mut Conn, engine: &str, sql: &str, w: &Where) -> Result<Page, AppError> {
    let started = Instant::now();
    // Protocolo binario (sentencia preparada): los valores llegan ya tipados.
    let mut result = c.exec_iter(sql, params(&w.params)).await.map_err(|e| my_error(engine, e))?;
    let meta = result.columns().map(|cols| columns_meta(&cols)).unwrap_or_default();
    let (mut cells, mut rows) = (Cells::shown(), Vec::new());
    while let Some(row) = result.next().await.map_err(|e| my_error(engine, e))? {
        rows.push(row_values(&row, &mut cells));
    }
    result.drop_result().await.map_err(|e| my_error(engine, e))?;
    let duration_ms = started.elapsed().as_millis() as u64;
    Ok((meta, rows, duration_ms))
}

/// Total de filas, también en una transacción de solo lectura (ver `table_data`).
pub async fn table_count(c: &mut Conn, engine: &str, flavor: Flavor, req: &TableDataRequest, cap: Option<i64>) -> Result<RowTotal, AppError> {
    let columns = catalog::columns(c, engine, &req.schema, &req.table).await?;
    if columns.is_empty() {
        return Err(catalog::not_found(engine, &req.schema, &req.table));
    }
    let w = build_where(engine, req, &columns)?;
    if w.sql.is_empty() && cap.is_some() {
        let estimate = catalog::table(c, engine, &req.schema, &req.table).await?.estimated_rows;
        if estimate >= COUNT_CAP {
            return Ok(RowTotal::estimate(estimate));
        }
    }
    let sql = count_sql(&format!("{}.{}{}", ident(&req.schema), ident(&req.table), w.sql), cap);
    c.query_drop(flavor.read_only_tx()).await.map_err(|e| my_error(engine, e))?;
    let n: Result<Option<i64>, _> = c.exec_first(sql, params(&w.params)).await;
    let _ = c.query_drop("ROLLBACK").await;
    Ok(RowTotal::counted(n.map_err(|e| my_error(engine, e))?.unwrap_or(0), cap))
}

fn find<'a>(engine: &str, columns: &'a [ColumnInfo], name: &str) -> Result<&'a ColumnInfo, AppError> {
    columns.iter().find(|c| c.name == name).ok_or_else(|| {
        AppError::from_db(db_message(engine, Severity::Error, 1054, &format!("Unknown column '{name}' in 'where clause'")))
    })
}

fn build_where(engine: &str, req: &TableDataRequest, columns: &[ColumnInfo]) -> Result<Where, AppError> {
    if let Some(raw) = req.raw_where.as_deref().map(str::trim).filter(|s| !s.is_empty()) {
        let clause = format!(" WHERE ({raw})");
        return Ok(Where { sql: clause.clone(), shown: clause, params: Vec::new() });
    }
    let mut params = Vec::new();
    let mut sql = Vec::new();
    let mut shown = Vec::new();
    for f in &req.filters {
        let (s, v) = condition(f, find(engine, columns, &f.column)?, &mut params)?;
        sql.push(s);
        shown.push(v);
    }
    if sql.is_empty() {
        return Ok(Where { sql: String::new(), shown: String::new(), params });
    }
    Ok(Where { sql: format!(" WHERE {}", sql.join(" AND ")), shown: format!(" WHERE {}", shown.join(" AND ")), params })
}

/// Una condición: (SQL con `?`, SQL para mostrar con el valor escrito). MySQL convierte el texto al
/// tipo de la columna al comparar, así que no hace falta conversión explícita.
fn condition(f: &TableFilter, col: &ColumnInfo, params: &mut Vec<String>) -> Result<(String, String), AppError> {
    let q = ident(&col.name);
    let mut bind = |value: &str| -> (String, String) {
        params.push(value.to_string());
        ("?".to_string(), literal(value))
    };
    Ok(match f.operator.as_str() {
        op @ ("=" | "<>" | ">" | "<" | ">=" | "<=") => {
            let (p, v) = bind(&f.value);
            (format!("{q} {op} {p}"), format!("{q} {op} {v}"))
        }
        "LIKE" => {
            let (p, v) = bind(&f.value);
            (format!("CAST({q} AS CHAR) LIKE {p}"), format!("CAST({q} AS CHAR) LIKE {v}"))
        }
        // MySQL no tiene ILIKE: se compara en minúsculas.
        "ILIKE" => {
            let (p, v) = bind(&f.value);
            (format!("LOWER(CAST({q} AS CHAR)) LIKE LOWER({p})"), format!("LOWER(CAST({q} AS CHAR)) LIKE LOWER({v})"))
        }
        op @ ("IN" | "NOT IN") => {
            let items: Vec<(String, String)> = f.value.split(',').map(str::trim).filter(|s| !s.is_empty()).map(&mut bind).collect();
            if items.is_empty() {
                return Err(AppError::new(t!("driver.theFilterOnNeedsAtLeast", op = op, name = col.name)).with_code("VALIDATION"));
            }
            let (ps, vs): (Vec<_>, Vec<_>) = items.into_iter().unzip();
            (format!("{q} {op} ({})", ps.join(", ")), format!("{q} {op} ({})", vs.join(", ")))
        }
        op @ ("IS NULL" | "IS NOT NULL") => (format!("{q} {op}"), format!("{q} {op}")),
        "BETWEEN" => {
            let (p1, v1) = bind(&f.value);
            let (p2, v2) = bind(f.value2.as_deref().unwrap_or(""));
            (format!("{q} BETWEEN {p1} AND {p2}"), format!("{q} BETWEEN {v1} AND {v2}"))
        }
        other => return Err(AppError::new(t!("driver.unsupportedFilterOperator", other = other)).with_code("VALIDATION")),
    })
}
