//! Visor de tabla sobre ClickHouse: filtros como parámetros tipados (`{p0:Int32}`, con el tipo de la columna).

use std::time::Instant;

use super::errors::missing_table;
use super::catalog;
use super::client::Reader;
use super::run::{columns as result_columns, convert, Exec};
use super::values::{base_type, ident, literal};
use crate::modules::explorer::dtos::ColumnInfo;
use crate::modules::query::cells::Cells;
use crate::modules::query::dtos::{QueryResult, TableDataRequest, TableDataResponse, TableFilter};
use crate::modules::query::ordering::{order_clause, order_terms};
use crate::modules::query::totals::{count_sql, RowTotal};
use crate::modules::shared::errors::AppError;
use crate::modules::shared::i18n::t;

pub async fn table_data(x: &Exec<'_>, req: &TableDataRequest) -> Result<TableDataResponse, AppError> {
    let db = if req.schema.is_empty() { x.database } else { &req.schema };
    let types = column_types(x, db, &req.table).await?;
    let columns = catalog::columns(x.client, db, &req.table).await?;
    let from = format!("{}.{}", ident(db), ident(&req.table));
    let (where_sql, shown_where, params) = build_where(req, &columns, &types)?;
    if let Some(o) = &req.order_by {
        find(&columns, &o.column)?;
    }
    let order = order_clause(&order_terms(req.order_by.as_ref(), &columns, None), ident);
    let page = format!(" LIMIT {} OFFSET {}", req.limit, req.offset);
    let full = format!("SELECT *\nFROM {from}{}{order}", shown_where.replace(" WHERE ", "\nWHERE ")).replace(" ORDER BY ", "\nORDER BY ");
    let shown = format!("{full}{page}");

    let started = Instant::now();
    let mut q = x.query(&format!("SELECT * FROM {from}{where_sql}{order}{page}"), 0);
    q.params = params.clone();
    let mut r = Reader::new(x.client.send(&q).await?);
    r.header().await?;
    let cols = result_columns(&r);
    let mut cells = Cells::shown();
    let mut rows = Vec::new();
    while let Some(row) = r.row().await? {
        rows.push(convert(row, &r.types, &mut cells));
    }
    let duration_ms = started.elapsed().as_millis() as u64;
    Ok(TableDataResponse {
        result: QueryResult { columns: cols, rows, rows_affected: None, duration_ms, truncated: false, statement: shown, messages: Vec::new() },
        export_statement: full,
    })
}

/// Sin filtros, ClickHouse ya sabe cuántas hay: el tope solo hace falta al filtrar.
pub async fn table_count(x: &Exec<'_>, req: &TableDataRequest, cap: Option<i64>) -> Result<RowTotal, AppError> {
    let db = if req.schema.is_empty() { x.database } else { &req.schema };
    let types = column_types(x, db, &req.table).await?;
    let columns = catalog::columns(x.client, db, &req.table).await?;
    let (where_sql, _, params) = build_where(req, &columns, &types)?;
    let cap = cap.filter(|_| !where_sql.is_empty());
    let mut q = x.query(&count_sql(&format!("{}.{}{where_sql}", ident(db), ident(&req.table)), cap), 1);
    q.params = params;
    let n = x.client.fetch(&q).await?.first().and_then(|r| r[0].as_str().and_then(|s| s.parse().ok()).or(r[0].as_i64()));
    Ok(RowTotal::counted(n.unwrap_or(0), cap))
}

/// Tipo completo de cada columna (con `Nullable(…)`), para tipar los parámetros.
async fn column_types(x: &Exec<'_>, db: &str, table: &str) -> Result<Vec<(String, String)>, AppError> {
    let q = super::client::Query::new("SELECT name, type FROM system.columns WHERE database = {db:String} AND table = {t:String}", "")
        .param("db", db)
        .param("t", table)
        .read_only();
    let rows = x.client.fetch(&q).await?;
    if rows.is_empty() {
        return Err(missing_table(db, table));
    }
    Ok(rows.iter().map(|r| (r[0].as_str().unwrap_or_default().to_string(), r[1].as_str().unwrap_or_default().to_string())).collect())
}

fn find<'a>(columns: &'a [ColumnInfo], name: &str) -> Result<&'a ColumnInfo, AppError> {
    columns.iter().find(|c| c.name == name).ok_or_else(|| AppError::new(format!("Unknown column {name}")).with_code("UNKNOWN_IDENTIFIER"))
}

type Where = (String, String, Vec<(String, String)>);

/// (SQL con parámetros, SQL para mostrar con los valores, parámetros).
fn build_where(req: &TableDataRequest, columns: &[ColumnInfo], types: &[(String, String)]) -> Result<Where, AppError> {
    if let Some(raw) = req.raw_where.as_deref().map(str::trim).filter(|s| !s.is_empty()) {
        let clause = format!(" WHERE ({raw})");
        return Ok((clause.clone(), clause, Vec::new()));
    }
    let mut params = Vec::new();
    let (mut sql, mut shown) = (Vec::new(), Vec::new());
    for f in &req.filters {
        let col = find(columns, &f.column)?;
        let ty = types.iter().find(|(n, _)| n == &col.name).map(|(_, t)| base_type(t).to_string()).unwrap_or_else(|| "String".into());
        let (s, v) = condition(f, col, &ty, &mut params)?;
        sql.push(s);
        shown.push(v);
    }
    if sql.is_empty() {
        return Ok((String::new(), String::new(), params));
    }
    Ok((format!(" WHERE {}", sql.join(" AND ")), format!(" WHERE {}", shown.join(" AND ")), params))
}

fn condition(f: &TableFilter, col: &ColumnInfo, ty: &str, params: &mut Vec<(String, String)>) -> Result<(String, String), AppError> {
    let q = ident(&col.name);
    let mut bind = |value: &str, ty: &str| {
        let name = format!("p{}", params.len());
        params.push((name.clone(), value.to_string()));
        (format!("{{{name}:{ty}}}"), literal(value))
    };
    Ok(match f.operator.as_str() {
        op @ ("=" | "<>" | ">" | "<" | ">=" | "<=") => {
            let (p, v) = bind(&f.value, ty);
            (format!("{q} {op} {p}"), format!("{q} {op} {v}"))
        }
        // Como texto, para poder buscar también en columnas numéricas o de fecha.
        op @ ("LIKE" | "ILIKE") => {
            let (p, v) = bind(&f.value, "String");
            (format!("toString({q}) {op} {p}"), format!("toString({q}) {op} {v}"))
        }
        op @ ("IN" | "NOT IN") => {
            let items: Vec<(String, String)> = f.value.split(',').map(str::trim).filter(|s| !s.is_empty()).map(|v| bind(v, ty)).collect();
            if items.is_empty() {
                return Err(AppError::new(t!("driver.theFilterOnNeedsAtLeast", op = op, name = col.name)).with_code("VALIDATION"));
            }
            let (ps, vs): (Vec<_>, Vec<_>) = items.into_iter().unzip();
            (format!("{q} {op} ({})", ps.join(", ")), format!("{q} {op} ({})", vs.join(", ")))
        }
        op @ ("IS NULL" | "IS NOT NULL") => (format!("{q} {op}"), format!("{q} {op}")),
        "BETWEEN" => {
            let (p1, v1) = bind(&f.value, ty);
            let (p2, v2) = bind(f.value2.as_deref().unwrap_or(""), ty);
            (format!("{q} BETWEEN {p1} AND {p2}"), format!("{q} BETWEEN {v1} AND {v2}"))
        }
        other => return Err(AppError::new(t!("driver.unsupportedFilterOperator", other = other)).with_code("VALIDATION")),
    })
}
