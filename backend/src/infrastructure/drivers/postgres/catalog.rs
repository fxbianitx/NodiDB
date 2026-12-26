//! Explorador sobre `pg_catalog`.

use tokio_postgres::Client;

use super::errors::missing_table;
use super::errors::pg_error;
use crate::modules::explorer::dtos::{
    ColumnInfo, DatabaseInfo, ForeignKeyRef, FunctionSummary, IndexInfo, RelationInfo, SchemaInfo, TableKind, TableSummary,
};
use crate::modules::shared::errors::AppError;

type R<T> = Result<T, AppError>;

pub async fn databases(c: &Client) -> R<Vec<DatabaseInfo>> {
    let rows = c
        .query("SELECT datname::text FROM pg_database WHERE NOT datistemplate AND datallowconn ORDER BY 1", &[])
        .await
        .map_err(pg_error)?;
    Ok(rows.iter().map(|r| DatabaseInfo { name: r.get(0) }).collect())
}

pub async fn schemas(c: &Client) -> R<Vec<SchemaInfo>> {
    let rows = c
        .query(
            "SELECT nspname::text FROM pg_namespace
             WHERE nspname NOT LIKE 'pg\\_%' AND nspname <> 'information_schema'
             ORDER BY nspname = 'public' DESC, nspname",
            &[],
        )
        .await
        .map_err(pg_error)?;
    Ok(rows.iter().map(|r| SchemaInfo { name: r.get(0) }).collect())
}

/// `table`: None = todas las del esquema, con las particiones dentro de su tabla. Con nombre, también una partición suelta.
pub async fn tables(c: &Client, schema: &str, table: Option<&str>) -> R<Vec<TableSummary>> {
    let sql = |rows: &str, size: &str| {
        format!(
            "SELECT c.relname::text, c.relkind::text, {rows}::int8,
                    -- Sin tamaño si otra sesión la borra en este momento.
                    COALESCE(CASE WHEN c.relkind IN ('r','p','m') THEN {size} ELSE 0 END, 0)::int8,
                    obj_description(c.oid, 'pg_class')
             FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
             WHERE n.nspname = $1 AND c.relkind IN ('r','p','v','m','f')
               AND CASE WHEN $2::text IS NULL THEN NOT COALESCE(c.relispartition, false) ELSE c.relname = $2 END
             ORDER BY c.relname"
        )
    };
    // Una tabla con particiones no guarda nada ella misma: cuentan las suyas.
    let own_rows = "GREATEST(c.reltuples, 0)";
    let all_rows = format!(
        "CASE WHEN c.relkind = 'p' THEN COALESCE((SELECT sum(GREATEST(k.reltuples, 0)) FROM pg_partition_tree(c.oid) t
            JOIN pg_class k ON k.oid = t.relid WHERE t.isleaf), 0) ELSE {own_rows} END"
    );
    let size = "CASE WHEN c.relkind = 'p' THEN COALESCE((SELECT sum(pg_total_relation_size(t.relid)) FROM pg_partition_tree(c.oid) t), 0)
            ELSE pg_total_relation_size(c.oid) END";
    let rows = match c.query(&sql(&all_rows, size), &[&schema, &table]).await {
        // CockroachDB no tiene estas funciones (42883 = función inexistente): sin tamaño.
        Err(e) if e.code() == Some(&tokio_postgres::error::SqlState::UNDEFINED_FUNCTION) => {
            c.query(&sql(own_rows, "0"), &[&schema, &table]).await.map_err(pg_error)?
        }
        other => other.map_err(pg_error)?,
    };
    Ok(rows
        .iter()
        .map(|r| TableSummary {
            schema: schema.to_string(),
            name: r.get(0),
            kind: match r.get::<_, String>(1).as_str() {
                "v" => TableKind::View,
                "m" => TableKind::MaterializedView,
                _ => TableKind::Table,
            },
            estimated_rows: r.get(2),
            size_bytes: r.get(3),
            comment: r.get(4),
        })
        .collect())
}

pub async fn table(c: &Client, schema: &str, table: &str) -> R<TableSummary> {
    tables(c, schema, Some(table))
        .await?
        .into_iter()
        .next()
        .ok_or_else(|| missing_table(schema, table))
}

/// Filas estimadas, sin nada que falle en CockroachDB: se llama dentro de una transacción y un error la abortaría.
pub async fn estimated_rows(c: &Client, schema: &str, table: &str) -> R<i64> {
    let row = c
        .query_opt(
            // Con particiones, la suma de las suyas: la tabla principal no guarda filas.
            "WITH RECURSIVE t(oid) AS (
                SELECT c.oid FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace WHERE n.nspname = $1 AND c.relname = $2
                UNION ALL
                SELECT i.inhrelid FROM pg_inherits i JOIN t ON i.inhparent = t.oid JOIN pg_class p ON p.oid = t.oid WHERE p.relkind = 'p')
             SELECT COALESCE(sum(GREATEST(c.reltuples, 0)), 0)::int8 FROM pg_class c JOIN t ON t.oid = c.oid WHERE c.relkind <> 'p'",
            &[&schema, &table],
        )
        .await
        .map_err(pg_error)?;
    Ok(row.map_or(0, |r| r.get(0)))
}

pub async fn columns(c: &Client, schema: &str, table: &str) -> R<Vec<ColumnInfo>> {
    let rows = c
        .query(
            "SELECT a.attname::text, format_type(a.atttypid, a.atttypmod), NOT a.attnotnull,
                    pg_get_expr(d.adbin, d.adrelid),
                    COALESCE(a.attnum = ANY(pk.conkey), false),
                    fk.nspname::text, fk.relname::text, fk.attname::text,
                    col_description(c.oid, a.attnum)
             FROM pg_attribute a
             JOIN pg_class c ON c.oid = a.attrelid
             JOIN pg_namespace n ON n.oid = c.relnamespace
             LEFT JOIN pg_attrdef d ON d.adrelid = a.attrelid AND d.adnum = a.attnum
             LEFT JOIN pg_constraint pk ON pk.conrelid = c.oid AND pk.contype = 'p'
             LEFT JOIN LATERAL (
               SELECT fn.nspname, fc.relname, fa.attname
               FROM pg_constraint f
               JOIN pg_class fc ON fc.oid = f.confrelid
               JOIN pg_namespace fn ON fn.oid = fc.relnamespace
               JOIN pg_attribute fa ON fa.attrelid = f.confrelid AND fa.attnum = f.confkey[array_position(f.conkey, a.attnum)]
               WHERE f.conrelid = c.oid AND f.contype = 'f' AND a.attnum = ANY(f.conkey)
               LIMIT 1
             ) fk ON true
             WHERE n.nspname = $1 AND c.relname = $2 AND a.attnum > 0 AND NOT a.attisdropped
             ORDER BY a.attnum",
            &[&schema, &table],
        )
        .await
        .map_err(pg_error)?;
    Ok(rows
        .iter()
        .map(|r| ColumnInfo {
            name: r.get(0),
            data_type: r.get(1),
            nullable: r.get(2),
            default_value: r.get(3),
            is_primary_key: r.get(4),
            foreign_key: r.get::<_, Option<String>>(5).map(|schema| ForeignKeyRef { schema, table: r.get(6), column: r.get(7) }),
            comment: r.get(8),
        })
        .collect())
}

pub async fn functions(c: &Client, schema: &str) -> R<Vec<FunctionSummary>> {
    let rows = c
        .query(
            "SELECT p.proname::text, COALESCE(pg_get_function_result(p.oid), ''), COALESCE(pg_get_function_arguments(p.oid), '')
             FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
             WHERE n.nspname = $1 AND p.prokind IN ('f', 'p')
             ORDER BY p.proname",
            &[&schema],
        )
        .await
        .map_err(pg_error)?;
    Ok(rows
        .iter()
        .map(|r| FunctionSummary { schema: schema.to_string(), name: r.get(0), return_type: r.get(1), arguments: r.get(2) })
        .collect())
}

pub async fn indexes(c: &Client, schema: &str, table: &str) -> R<Vec<IndexInfo>> {
    let rows = c
        .query(
            "SELECT i.relname::text,
                    ARRAY(SELECT a.attname::text FROM unnest(x.indkey::int2[]) WITH ORDINALITY k(attnum, ord)
                          JOIN pg_attribute a ON a.attrelid = x.indrelid AND a.attnum = k.attnum ORDER BY k.ord),
                    x.indisunique, x.indisprimary, am.amname::text
             FROM pg_index x
             JOIN pg_class i ON i.oid = x.indexrelid
             JOIN pg_class c ON c.oid = x.indrelid
             JOIN pg_namespace n ON n.oid = c.relnamespace
             JOIN pg_am am ON am.oid = i.relam
             WHERE n.nspname = $1 AND c.relname = $2
             ORDER BY x.indisprimary DESC, i.relname",
            &[&schema, &table],
        )
        .await
        .map_err(pg_error)?;
    Ok(rows
        .iter()
        .map(|r| IndexInfo { name: r.get(0), columns: r.get(1), is_unique: r.get(2), is_primary: r.get(3), method: r.get(4) })
        .collect())
}

/// `outgoing`: FKs de esta tabla hacia otras; si no, FKs de otras tablas hacia esta.
pub async fn relations(c: &Client, schema: &str, table: &str, outgoing: bool) -> R<Vec<RelationInfo>> {
    let filter = if outgoing { "n.nspname = $1 AND c.relname = $2" } else { "fn.nspname = $1 AND fc.relname = $2" };
    let sql = format!(
        "SELECT n.nspname || '.' || c.relname, ca.attname::text, fn.nspname || '.' || fc.relname, fa.attname::text, con.conname::text
         FROM pg_constraint con
         JOIN pg_class c ON c.oid = con.conrelid JOIN pg_namespace n ON n.oid = c.relnamespace
         JOIN pg_class fc ON fc.oid = con.confrelid JOIN pg_namespace fn ON fn.oid = fc.relnamespace
         CROSS JOIN LATERAL unnest(con.conkey, con.confkey) AS k(col, fcol)
         JOIN pg_attribute ca ON ca.attrelid = con.conrelid AND ca.attnum = k.col
         JOIN pg_attribute fa ON fa.attrelid = con.confrelid AND fa.attnum = k.fcol
         WHERE con.contype = 'f' AND {filter}
         ORDER BY con.conname"
    );
    let rows = c.query(&sql, &[&schema, &table]).await.map_err(pg_error)?;
    Ok(rows
        .iter()
        .map(|r| RelationInfo { from_table: r.get(0), from_column: r.get(1), to_table: r.get(2), to_column: r.get(3), constraint_name: r.get(4) })
        .collect())
}

/// Literal de texto SQL (`'…'` con comillas duplicadas).
pub fn literal(s: &str) -> String {
    format!("'{}'", s.replace('\'', "''"))
}

/// Identificador entre comillas dobles.
pub fn ident(s: &str) -> String {
    format!("\"{}\"", s.replace('"', "\"\""))
}
