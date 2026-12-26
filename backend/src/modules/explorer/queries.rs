//! Consultas del explorador que no dependen del motor.

use futures_util::{stream, StreamExt, TryStreamExt};

use super::dtos::{ErColumn, ErColumnPair, ErRelation, ErTable, RelationInfo, SchemaGraph};
use crate::modules::shared::errors::AppError;
use crate::modules::shared::ports::DbSession;

/// Tablas cuyo detalle se pide a la vez cuando el motor no da el esquema entero.
const DETAILS_AT_ONCE: usize = 6;

/// Grafo del esquema para el diagrama ER: tablas con columnas y FKs (sin relaciones a otros esquemas).
/// Con `schema_details` si el motor lo tiene; si no, con `list_tables` + `table_details`, así sirve para cualquier motor.
pub async fn schema_graph(session: &dyn DbSession, database: &str, schema: &str) -> Result<SchemaGraph, AppError> {
    let details = match session.schema_details(database, schema).await? {
        Some(details) => details,
        None => {
            let summaries = session.list_tables(database, schema).await?;
            // Unas pocas a la vez: todas juntas agotaban el pool y las que esperaban de más fallaban.
            // (Los futuros van en un Vec: con el `map` perezoso dentro del stream el futuro del comando no es `Send`.)
            let pending: Vec<_> = summaries.iter().map(|s| session.table_details(database, schema, &s.name)).collect();
            stream::iter(pending)
                .buffered(DETAILS_AT_ONCE)
                .try_collect::<Vec<_>>()
                .await?
        }
    };
    let names: std::collections::HashSet<&str> = details.iter().map(|d| d.summary.name.as_str()).collect();
    let id = |name: &str| format!("{schema}.{name}");
    let short = |qualified: &str| qualified.rsplit('.').next().unwrap_or(qualified).to_string();

    let tables = details
        .iter()
        .map(|d| ErTable {
            id: id(&d.summary.name),
            schema: schema.to_string(),
            name: d.summary.name.clone(),
            kind: d.summary.kind,
            estimated_rows: d.summary.estimated_rows,
            columns: d
                .columns
                .iter()
                .map(|c| ErColumn {
                    name: c.name.clone(),
                    data_type: c.data_type.clone(),
                    nullable: c.nullable,
                    is_primary_key: c.is_primary_key,
                    is_foreign_key: c.foreign_key.is_some(),
                })
                .collect(),
        })
        .collect();

    let relations = details
        .iter()
        .flat_map(|d| {
            let inside = d.relations_out.iter().filter(|r| r.to_table.starts_with(&format!("{schema}.")) && names.contains(short(&r.to_table).as_str()));
            foreign_keys(inside)
                .into_iter()
                .map(|key| {
                    let first = key[0];
                    let columns: Vec<ErColumnPair> = key.iter().map(|r| ErColumnPair { from: r.from_column.clone(), to: r.to_column.clone() }).collect();
                    ErRelation {
                        id: format!("{}:{}.{}", first.constraint_name, d.summary.name, first.from_column),
                        constraint_name: first.constraint_name.clone(),
                        from_table: id(&d.summary.name),
                        from_column: first.from_column.clone(),
                        to_table: id(&short(&first.to_table)),
                        to_column: first.to_column.clone(),
                        // Basta una columna con NULL para que la clave no apunte a nadie.
                        nullable: d.columns.iter().any(|c| c.nullable && columns.iter().any(|p| p.from == c.name)),
                        // 1 a 1 si un índice único (o la PK) cubre exactamente las columnas de la FK.
                        unique: d.indexes.iter().any(|i| {
                            i.is_unique && i.columns.len() == columns.len() && columns.iter().all(|p| i.columns.contains(&p.from))
                        }),
                        columns,
                    }
                })
                .collect::<Vec<_>>()
        })
        .collect();

    Ok(SchemaGraph { tables, relations })
}

/// Junta las columnas de cada clave foránea: los drivers dan una fila por columna.
fn foreign_keys<'a>(rows: impl Iterator<Item = &'a RelationInfo>) -> Vec<Vec<&'a RelationInfo>> {
    let mut keys: Vec<Vec<&RelationInfo>> = Vec::new();
    for r in rows {
        match keys.iter_mut().find(|k| k[0].constraint_name == r.constraint_name && k[0].to_table == r.to_table) {
            Some(key) => key.push(r),
            None => keys.push(vec![r]),
        }
    }
    keys
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn una_clave_de_dos_columnas_es_una_relacion() {
        let r = |constraint: &str, from: &str, to: &str| RelationInfo {
            from_table: "s.lineas".into(),
            from_column: from.into(),
            to_table: "s.pedidos".into(),
            to_column: to.into(),
            constraint_name: constraint.into(),
        };
        let rows = [r("fk_pedido", "anio", "anio"), r("fk_otra", "x", "id"), r("fk_pedido", "numero", "numero")];
        let keys = foreign_keys(rows.iter());
        let columns: Vec<Vec<&str>> = keys.iter().map(|k| k.iter().map(|r| r.from_column.as_str()).collect()).collect();
        assert_eq!(columns, vec![vec!["anio", "numero"], vec!["x"]]);
    }
}
