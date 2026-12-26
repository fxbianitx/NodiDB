//! Estimación con `EXPLAIN FORMAT=JSON`: tablas con `access_type = ALL` (recorrido completo) y sus filas
//! estimadas. Vale para MySQL (`rows_examined_per_scan`) y MariaDB (`rows`). TiDB no admite ese formato: se lee su
//! `EXPLAIN` normal. No ejecuta la consulta.

use mysql_async::prelude::Queryable;
use mysql_async::Conn;
use serde_json::Value;

use super::errors::my_error;
use crate::modules::query::dtos::{FullScan, QueryEstimate};
use crate::modules::shared::errors::AppError;

pub async fn estimate(conn: &mut Conn, engine: &str, sql: &str) -> Result<Option<QueryEstimate>, AppError> {
    if engine == "tidb" {
        // id, estRows, task, access object, operator info.
        let plan: Vec<(String, String, String, String, String)> = conn.query(format!("EXPLAIN {sql}")).await.map_err(|e| my_error(engine, e))?;
        let full_scans = plan.iter().filter_map(|(id, rows, _, object, _)| tidb_full_scan(id, rows, object)).collect();
        return Ok(Some(total(full_scans)));
    }
    let plan: Option<String> = conn.query_first(format!("EXPLAIN FORMAT=JSON {sql}")).await.map_err(|e| my_error(engine, e))?;
    let Some(plan) = plan.and_then(|p| serde_json::from_str::<Value>(&p).ok()) else { return Ok(None) };
    let mut full_scans = Vec::new();
    collect(&plan, &mut full_scans);
    Ok(Some(total(full_scans)))
}

fn total(full_scans: Vec<FullScan>) -> QueryEstimate {
    QueryEstimate { scanned_rows: full_scans.iter().map(|s| s.rows).sum(), full_scans }
}

/// «└─TableFullScan_5», «5000.00», «table:pesada, partition:p0» → recorrido completo de `pesada`.
fn tidb_full_scan(id: &str, rows: &str, object: &str) -> Option<FullScan> {
    if !id.contains("TableFullScan") {
        return None;
    }
    let table = object.split(',').find_map(|part| part.trim().strip_prefix("table:")).unwrap_or("?").to_string();
    Some(FullScan { table, rows: rows.parse().unwrap_or(0.0) })
}

fn collect(v: &Value, out: &mut Vec<FullScan>) {
    match v {
        Value::Object(map) => {
            if map.get("access_type").and_then(Value::as_str) == Some("ALL") {
                let rows = ["rows_examined_per_scan", "rows"].iter().find_map(|k| map.get(*k).and_then(Value::as_f64)).unwrap_or(0.0);
                let table = map.get("table_name").and_then(Value::as_str).unwrap_or("?").to_string();
                out.push(FullScan { table, rows });
            }
            map.values().for_each(|child| collect(child, out));
        }
        Value::Array(items) => items.iter().for_each(|child| collect(child, out)),
        _ => {}
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn plan_de_tidb() {
        let scan = tidb_full_scan("  └─TableFullScan_5", "5000.00", "table:pesada, partition:p0").unwrap();
        assert_eq!((scan.table.as_str(), scan.rows), ("pesada", 5000.0));
        assert!(tidb_full_scan("TableRangeScan_11", "9.00", "table:p").is_none());
    }
}
