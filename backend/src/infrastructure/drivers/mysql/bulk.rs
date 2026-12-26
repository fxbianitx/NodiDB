//! Catálogo de un esquema entero en cuatro consultas, para el diagrama ER. Pedir el detalle tabla a tabla
//! eran unas cinco consultas por tabla: con cientos de tablas, miles de consultas compitiendo por el pool,
//! y las que esperaban una conexión más de lo permitido fallaban («sin respuesta en 15 s»).

use std::collections::HashMap;

use mysql_async::prelude::Queryable;
use mysql_async::Conn;

use super::catalog::{self, group_indexes, push_column, relation, ColumnRow, IndexRow, RelationRow, COLUMNS_FROM, COLUMN_FIELDS, RELATIONS_SELECT};
use super::errors::my_error;
use crate::modules::explorer::dtos::{ColumnInfo, RelationInfo, TableDetails};
use crate::modules::shared::errors::AppError;

/// `ColumnRow` con el nombre de la tabla delante (mysql_async no lee tuplas anidadas).
type TableColumnRow = (String, String, String, String, Option<String>, String, Option<String>, String, Option<String>, Option<String>, Option<String>);

/// Detalle de todas las tablas del esquema. `relations_in` solo trae las que vienen del mismo esquema.
pub async fn schema_details(c: &mut Conn, engine: &str, schema: &str) -> Result<Vec<TableDetails>, AppError> {
    let err = |e| my_error(engine, e);
    let tables = catalog::tables(c, engine, schema).await?;

    let rows: Vec<(String, ColumnRow)> = c
        .exec_map(
            format!("SELECT c.TABLE_NAME, {COLUMN_FIELDS} {COLUMNS_FROM} WHERE c.TABLE_SCHEMA = ? ORDER BY c.TABLE_NAME, c.ORDINAL_POSITION"),
            (schema,),
            |(t, a, b, d, e, f, g, h, i, j, k): TableColumnRow| (t, (a, b, d, e, f, g, h, i, j, k)),
        )
        .await
        .map_err(err)?;
    let mut columns: HashMap<String, Vec<ColumnInfo>> = HashMap::new();
    for (table, row) in rows {
        push_column(columns.entry(table).or_default(), row);
    }

    let rows: Vec<(String, IndexRow)> = c
        .exec_map(
            "SELECT TABLE_NAME, INDEX_NAME, COLUMN_NAME, NON_UNIQUE, INDEX_TYPE
             FROM information_schema.STATISTICS
             WHERE TABLE_SCHEMA = ?
             ORDER BY TABLE_NAME, INDEX_NAME = 'PRIMARY' DESC, INDEX_NAME, SEQ_IN_INDEX",
            (schema,),
            |(t, a, b, d, e): (String, String, Option<String>, i64, String)| (t, (a, b, d, e)),
        )
        .await
        .map_err(err)?;
    let mut index_rows: HashMap<String, Vec<IndexRow>> = HashMap::new();
    for (table, row) in rows {
        index_rows.entry(table).or_default().push(row);
    }

    let rows: Vec<RelationRow> = c
        .exec(
            format!("{RELATIONS_SELECT} WHERE TABLE_SCHEMA = ? AND REFERENCED_TABLE_NAME IS NOT NULL ORDER BY TABLE_NAME, CONSTRAINT_NAME, ORDINAL_POSITION"),
            (schema,),
        )
        .await
        .map_err(err)?;
    let mut outgoing: HashMap<String, Vec<RelationInfo>> = HashMap::new();
    let mut incoming: HashMap<String, Vec<RelationInfo>> = HashMap::new();
    for row in rows {
        let (from, to, same_schema) = (row.1.clone(), row.4.clone(), row.3 == schema);
        let r = relation(row);
        if same_schema {
            incoming.entry(to).or_default().push(r.clone());
        }
        outgoing.entry(from).or_default().push(r);
    }

    // Mismo orden que la consulta tabla a tabla (por restricción; dentro de cada una, por posición).
    for list in incoming.values_mut() {
        list.sort_by(|a, b| a.constraint_name.cmp(&b.constraint_name));
    }

    Ok(tables
        .into_iter()
        .map(|summary| {
            let name = summary.name.clone();
            TableDetails {
                columns: columns.remove(&name).unwrap_or_default(),
                indexes: group_indexes(index_rows.remove(&name).unwrap_or_default()),
                relations_out: outgoing.remove(&name).unwrap_or_default(),
                relations_in: incoming.remove(&name).unwrap_or_default(),
                summary,
            }
        })
        .collect())
}
