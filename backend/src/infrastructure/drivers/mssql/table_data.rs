//! Visor de tabla en SQL Server: SELECT con filtros, orden y paginación (`OFFSET … FETCH`). Identificadores
//! entre corchetes y valores como parámetros (`@P1`, nunca concatenados). La consulta que se muestra
//! lleva los valores escritos.

use std::time::Instant;

use super::catalog::{self, ident, literal};
use super::errors::{db_message, ms_error};
use super::values::select_list;
use super::{guard, num, query_meta, rows, Client};
use crate::modules::explorer::dtos::ColumnInfo;
use crate::modules::query::dtos::{QueryResult, TableDataRequest, TableDataResponse, TableFilter};
use crate::modules::query::ordering::{order_clause, order_terms};
use crate::modules::query::totals::{RowTotal, COUNT_CAP};
use crate::modules::shared::errors::AppError;
use crate::modules::shared::i18n::t;

struct Where {
    sql: String,
    shown: String,
    params: Vec<String>,
}

/// Una condición libre (escrita a mano o propuesta por un agente) nunca escribe, tampoco en una conexión que sí
/// puede: se comprueba que sea una sola expresión y, además, todo corre en una transacción que se deshace.
pub async fn table_data(c: &mut Client, engine: &str, req: &TableDataRequest) -> Result<TableDataResponse, AppError> {
    let Some(raw) = raw_condition(req) else { return read(c, engine, req).await };
    guard::check_condition(raw)?;
    c.begin_transaction().await.map_err(|e| ms_error(engine, e))?;
    let page = read(c, engine, req).await?;
    c.rollback_transaction().await.map_err(|e| ms_error(engine, e))?;
    Ok(page)
}

fn raw_condition(req: &TableDataRequest) -> Option<&str> {
    req.raw_where.as_deref().map(str::trim).filter(|s| !s.is_empty())
}

async fn read(c: &mut Client, engine: &str, req: &TableDataRequest) -> Result<TableDataResponse, AppError> {
    let columns = catalog::columns(c, engine, &req.schema, &req.table).await?;
    if columns.is_empty() {
        return Err(catalog::not_found(engine, &req.schema, &req.table));
    }
    let from = format!("{}.{}", ident(&req.schema), ident(&req.table));
    let w = build_where(engine, req, &columns)?;
    if let Some(o) = &req.order_by {
        find(engine, &columns, &o.column)?;
    }
    // Clave primaria por defecto y como desempate. OFFSET exige ORDER BY: sin clave, el orden del servidor.
    let order = match order_clause(&order_terms(req.order_by.as_ref(), &columns, None), ident) {
        o if o.is_empty() => " ORDER BY (SELECT NULL)".to_string(),
        o => o,
    };
    let page = format!(" OFFSET {} ROWS FETCH NEXT {} ROWS ONLY", req.offset, req.limit);
    let list = select_list(columns.iter().map(|c| (c.name.as_str(), c.data_type.as_str())));
    let sql = format!("SELECT {list} FROM {from}{}{order}{page}", w.sql);
    let full = format!("SELECT {list}\nFROM {from}{}{order}", w.shown.replace(" WHERE ", "\nWHERE ").replace(" ORDER BY ", "\nORDER BY "));
    let shown = format!("{}{page}", full.replacen(&format!("SELECT {list}\n"), "SELECT *\n", 1));
    let params: Vec<&str> = w.params.iter().map(String::as_str).collect();

    let started = Instant::now();
    let (mut meta, data) = query_meta(c, engine, &sql, &params).await?;
    for m in meta.iter_mut() {
        if columns.iter().any(|c| c.name == m.name && c.data_type == "money") {
            m.data_type = "money".into();
        }
    }
    let duration_ms = started.elapsed().as_millis() as u64;

    Ok(TableDataResponse {
        result: QueryResult {
            columns: meta,
            rows: data,
            rows_affected: None,
            duration_ms,
            truncated: false,
            statement: shown,
            messages: Vec::new(),
        },
        export_statement: full,
    })
}

/// Total de filas. Una condición libre corre con las mismas reglas que en `table_data`.
pub async fn table_count(c: &mut Client, engine: &str, req: &TableDataRequest, cap: Option<i64>) -> Result<RowTotal, AppError> {
    let Some(raw) = raw_condition(req) else { return count(c, engine, req, cap).await };
    guard::check_condition(raw)?;
    c.begin_transaction().await.map_err(|e| ms_error(engine, e))?;
    let total = count(c, engine, req, cap).await?;
    c.rollback_transaction().await.map_err(|e| ms_error(engine, e))?;
    Ok(total)
}

async fn count(c: &mut Client, engine: &str, req: &TableDataRequest, cap: Option<i64>) -> Result<RowTotal, AppError> {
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
    let from = format!("{}.{}{}", ident(&req.schema), ident(&req.table), w.sql);
    let sql = match cap {
        Some(cap) => format!("SELECT COUNT_BIG(*) FROM (SELECT TOP ({}) 1 AS x FROM {from}) q", cap + 1),
        None => format!("SELECT COUNT_BIG(*) FROM {from}"),
    };
    let params: Vec<&str> = w.params.iter().map(String::as_str).collect();
    let r = rows(c, engine, &sql, &params).await?;
    Ok(RowTotal::counted(r.first().map(|r| num(&r[0])).unwrap_or(0), cap))
}

fn find<'a>(engine: &str, columns: &'a [ColumnInfo], name: &str) -> Result<&'a ColumnInfo, AppError> {
    columns
        .iter()
        .find(|c| c.name == name)
        .ok_or_else(|| AppError::from_db(db_message(engine, 207, &format!("Invalid column name '{name}'."))))
}

fn build_where(engine: &str, req: &TableDataRequest, columns: &[ColumnInfo]) -> Result<Where, AppError> {
    if let Some(raw) = raw_condition(req) {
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

/// Una condición: (SQL con `@Pn`, SQL para mostrar con el valor escrito). SQL Server convierte el texto al
/// tipo de la columna al comparar (números, fechas, GUID).
fn condition(f: &TableFilter, col: &ColumnInfo, params: &mut Vec<String>) -> Result<(String, String), AppError> {
    let q = ident(&col.name);
    let text = format!("CAST({q} AS nvarchar(max))");
    let mut bind = |value: &str| -> (String, String) {
        params.push(value.to_string());
        (format!("@P{}", params.len()), literal(value))
    };
    Ok(match f.operator.as_str() {
        op @ ("=" | "<>" | ">" | "<" | ">=" | "<=") => {
            let (p, v) = bind(&f.value);
            (format!("{q} {op} {p}"), format!("{q} {op} {v}"))
        }
        "LIKE" => {
            let (p, v) = bind(&f.value);
            (format!("{text} LIKE {p}"), format!("{text} LIKE {v}"))
        }
        // Sin ILIKE: se compara en minúsculas (aunque la intercalación distinga mayúsculas).
        "ILIKE" => {
            let (p, v) = bind(&f.value);
            (format!("LOWER({text}) LIKE LOWER({p})"), format!("LOWER({text}) LIKE LOWER({v})"))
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
