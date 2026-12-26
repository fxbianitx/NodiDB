//! Estimación con `EXPLAIN (FORMAT JSON, VERBOSE)`: tablas recorridas enteras (Seq Scan) y sus filas, según las
//! estadísticas del catálogo (`reltuples`). No ejecuta la consulta.

use serde_json::Value;
use tokio_postgres::Client;

use super::errors::pg_error;
use crate::modules::query::dtos::{FullScan, QueryEstimate};
use crate::modules::shared::errors::AppError;

pub async fn estimate(client: &Client, sql: &str) -> Result<Option<QueryEstimate>, AppError> {
    // El plan sale en milisegundos; si no, mejor no retrasar la ejecución.
    client.batch_execute("SET statement_timeout = 3000").await.map_err(pg_error)?;
    let row = client.query_one(&format!("EXPLAIN (FORMAT JSON, VERBOSE) {sql}"), &[]).await.map_err(pg_error)?;
    let plan: Value = row.get(0);
    let mut scans = Vec::new();
    if let Some(root) = plan.get(0).and_then(|p| p.get("Plan")) {
        collect(root, &mut scans);
    }
    let mut full_scans = Vec::new();
    for (schema, table, plan_rows) in scans {
        let name = if schema.is_empty() { table.clone() } else { format!("{schema}.{table}") };
        // Filas reales de la tabla según el catálogo (-1 si nunca se analizó: se usa lo que estima el plan).
        let rel: Option<f32> = client
            .query_opt("SELECT reltuples FROM pg_class WHERE oid = to_regclass($1)", &[&format!("\"{}\".\"{}\"", schema.replace('"', "\"\""), table.replace('"', "\"\""))])
            .await
            .ok()
            .flatten()
            .map(|r| r.get(0));
        let rows = match rel {
            Some(n) if n >= 0.0 => n as f64,
            _ => plan_rows,
        };
        full_scans.push(FullScan { table: name, rows });
    }
    Ok(Some(QueryEstimate { scanned_rows: full_scans.iter().map(|s| s.rows).sum(), full_scans }))
}

/// CockroachDB no tiene `FORMAT JSON`: su plan es texto, una línea por fila.
pub async fn estimate_cockroach(client: &Client, sql: &str) -> Result<Option<QueryEstimate>, AppError> {
    client.batch_execute("SET statement_timeout = 3000").await.map_err(pg_error)?;
    let rows = client.query(&format!("EXPLAIN {sql}"), &[]).await.map_err(pg_error)?;
    let plan: Vec<String> = rows.iter().map(|r| r.get(0)).collect();
    let full_scans = cockroach_scans(&plan);
    Ok(Some(QueryEstimate { scanned_rows: full_scans.iter().map(|s| s.rows).sum(), full_scans }))
}

/// Cada «• scan» con `spans: FULL SCAN`: su tabla y sus filas (`estimated row count: 1,000 (100% of the table…)`).
fn cockroach_scans(plan: &[String]) -> Vec<FullScan> {
    let mut out = Vec::new();
    let mut current = FullScan { table: String::new(), rows: 0.0 };
    for line in plan {
        let line = line.trim_start_matches(|c: char| c.is_whitespace() || "│├└─".contains(c));
        if line.starts_with('•') {
            current = FullScan { table: String::new(), rows: 0.0 };
        } else if let Some(count) = line.strip_prefix("estimated row count: ") {
            // Con un LIMIT da un rango («1 - 50»): cuenta lo más que puede llegar a leer.
            let most = count.split(" (").next().unwrap_or("").rsplit(" - ").next().unwrap_or("");
            current.rows = most.replace(',', "").trim().parse().unwrap_or(0.0);
        } else if let Some(table) = line.strip_prefix("table: ") {
            current.table = table.split('@').next().unwrap_or(table).to_string();
        } else if line.starts_with("spans: FULL SCAN") {
            out.push(current.clone());
        }
    }
    out
}

/// (esquema, tabla, filas del plan) de cada «Seq Scan» del árbol.
fn collect(node: &Value, out: &mut Vec<(String, String, f64)>) {
    if node.get("Node Type").and_then(Value::as_str) == Some("Seq Scan") {
        let s = |k: &str| node.get(k).and_then(Value::as_str).unwrap_or("").to_string();
        out.push((s("Schema"), s("Relation Name"), node.get("Plan Rows").and_then(Value::as_f64).unwrap_or(0.0)));
    }
    for child in node.get("Plans").and_then(Value::as_array).into_iter().flatten() {
        collect(child, out);
    }
}

#[cfg(test)]
mod tests {
    use super::cockroach_scans;

    #[test]
    fn lee_el_plan_de_cockroachdb() {
        let plan = "distribution: local\nvectorized: true\n\n• hash join\n│ estimated row count: 1\n│\n├── • scan\n│     estimated row count: 1,250,000 (100% of the table; stats collected 0 seconds ago)\n│     table: orders@orders_pkey\n│     spans: FULL SCAN\n│\n├── • scan\n│     estimated row count: 1 - 50 (100% of the table)\n│     table: items@items_pkey\n│     spans: FULL SCAN (SOFT LIMIT)\n└── • scan\n      estimated row count: 1 (2.0% of the table)\n      table: users@users_pkey\n      spans: [/1 - /1]";
        let lines: Vec<String> = plan.lines().map(str::to_string).collect();
        let scans: Vec<(String, f64)> = cockroach_scans(&lines).into_iter().map(|s| (s.table, s.rows)).collect();
        assert_eq!(scans, [("orders".to_string(), 1_250_000.0), ("items".to_string(), 50.0)]);
    }
}
