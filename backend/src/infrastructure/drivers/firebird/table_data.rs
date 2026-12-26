//! Visor de tabla sobre Firebird: filtros como parámetros (`?`), identificadores citados, transacción de solo
//! lectura siempre. La condición libre (`raw_where`) pasa por el guardián y el servidor no admite una segunda sentencia.

use std::time::Instant;

use rsfbclient::SqlType;

use super::catalog;
use super::run::{in_tx, prepare_checked, read_rows, Conn};
use super::values::{ident, literal};
use crate::modules::explorer::dtos::{ColumnInfo, TableKind};
use crate::modules::query::dtos::{QueryResult, TableDataRequest, TableDataResponse, TableFilter};
use crate::modules::query::ordering::{order_clause, order_terms};
use crate::modules::query::totals::RowTotal;
use crate::modules::shared::errors::AppError;
use crate::modules::shared::i18n::t;

/// Columna de respaldo para ordenar tablas sin clave primaria (no va entre comillas).
const DB_KEY: &str = "RDB$DB_KEY";

pub fn table_data(c: &mut Conn, req: &TableDataRequest) -> Result<TableDataResponse, AppError> {
    let summary = catalog::table(c, &req.schema, &req.table)?;
    let columns = catalog::columns(c, &req.schema, &req.table)?;
    let from = ident(&req.table);
    let (where_sql, shown_where, params) = build_where(req, &columns)?;
    if let Some(o) = &req.order_by {
        find(&columns, &o.column)?;
    }
    let fallback = (summary.kind == TableKind::Table).then_some(DB_KEY);
    let quote = |c: &str| if c == DB_KEY { c.to_string() } else { ident(c) };
    let order = order_clause(&order_terms(req.order_by.as_ref(), &columns, fallback), quote);
    let page = format!(" OFFSET {} ROWS FETCH NEXT {} ROWS ONLY", req.offset, req.limit);
    let sql = format!("SELECT * FROM {from}{where_sql}{order}{page}");
    let full = format!("SELECT *\nFROM {from}{}{order}", shown_where.replace(" WHERE ", "\nWHERE ")).replace(" ORDER BY ", "\nORDER BY ");
    let shown = format!("{full}{page}");

    let started = Instant::now();
    let bind = || params.iter().map(|p| SqlType::Text(p.clone())).collect::<Vec<_>>();
    let (cols, data, _) = in_tx(c, true, &sql, |tr| {
        let mut st = prepare_checked(tr, &sql, true)?;
        read_rows(&mut st, bind(), req.limit, 0)
    })?;
    let duration_ms = started.elapsed().as_millis() as u64;

    Ok(TableDataResponse {
        result: QueryResult { columns: cols, rows: data, rows_affected: None, duration_ms, truncated: false, statement: shown, messages: Vec::new() },
        export_statement: full,
    })
}

pub fn table_count(c: &mut Conn, req: &TableDataRequest, cap: Option<i64>) -> Result<RowTotal, AppError> {
    let columns = catalog::columns(c, &req.schema, &req.table)?;
    let (where_sql, _, params) = build_where(req, &columns)?;
    let from = format!("{}{where_sql}", ident(&req.table));
    let sql = match cap {
        Some(cap) => format!("SELECT COUNT(*) FROM (SELECT FIRST {} 1 AS x FROM {from}) q", cap + 1),
        None => format!("SELECT COUNT(*) FROM {from}"),
    };
    let (_, r, _) = in_tx(c, true, &sql, |tr| {
        let mut st = prepare_checked(tr, &sql, true)?;
        read_rows(&mut st, params.iter().map(|p| SqlType::Text(p.clone())).collect(), 1, 0)
    })?;
    Ok(RowTotal::counted(r.first().and_then(|row| row.first()).and_then(|v| v.as_i64()).unwrap_or(0), cap))
}

fn find<'a>(columns: &'a [ColumnInfo], name: &str) -> Result<&'a ColumnInfo, AppError> {
    columns.iter().find(|c| c.name == name).ok_or_else(|| AppError::new(format!("Column unknown\n{name}")).with_code("42S22"))
}

/// (SQL con `?`, SQL para mostrar con los valores, parámetros).
fn build_where(req: &TableDataRequest, columns: &[ColumnInfo]) -> Result<(String, String, Vec<String>), AppError> {
    if let Some(raw) = req.raw_where.as_deref().map(str::trim).filter(|s| !s.is_empty()) {
        let clause = format!(" WHERE ({raw})");
        return Ok((clause.clone(), clause, Vec::new()));
    }
    let mut params = Vec::new();
    let (mut sql, mut shown) = (Vec::new(), Vec::new());
    for f in &req.filters {
        let (s, v) = condition(f, find(columns, &f.column)?, &mut params)?;
        sql.push(s);
        shown.push(v);
    }
    if sql.is_empty() {
        return Ok((String::new(), String::new(), params));
    }
    Ok((format!(" WHERE {}", sql.join(" AND ")), format!(" WHERE {}", shown.join(" AND ")), params))
}

fn condition(f: &TableFilter, col: &ColumnInfo, params: &mut Vec<String>) -> Result<(String, String), AppError> {
    let q = ident(&col.name);
    let mut bind = |value: &str| {
        params.push(value.to_string());
        ("?".to_string(), literal(value))
    };
    // Como texto, para poder buscar también en columnas numéricas o de fecha.
    let as_text = format!("CAST({q} AS VARCHAR(8191))");
    Ok(match f.operator.as_str() {
        op @ ("=" | "<>" | ">" | "<" | ">=" | "<=") => {
            let (p, v) = bind(&f.value);
            (format!("{q} {op} {p}"), format!("{q} {op} {v}"))
        }
        "LIKE" => {
            let (p, v) = bind(&f.value);
            (format!("{as_text} LIKE {p}"), format!("{as_text} LIKE {v}"))
        }
        // Firebird no tiene ILIKE.
        "ILIKE" => {
            let (p, v) = bind(&f.value);
            (format!("UPPER({as_text}) LIKE UPPER({p})"), format!("UPPER({as_text}) LIKE UPPER({v})"))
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
