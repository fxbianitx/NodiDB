//! Ayudas para los tests de los drivers: guardar una sola fila con `update_rows`.

use std::sync::Arc;

use serde_json::Value;

use super::dtos::{UpdateRowsRequest, UpdateRowsResult};
use crate::modules::query::dtos::ColumnMeta;
use crate::modules::shared::errors::AppError;
use crate::modules::shared::ports::db_driver::DbSession;

/// Petición de una fila.
pub fn update(schema: &str, table: &str, key: Value, original: Value, changes: Value) -> UpdateRowsRequest {
    serde_json::from_value(serde_json::json!({
        "schema": schema, "table": table, "rows": [{ "key": key, "original": original, "changes": changes }]
    }))
    .unwrap()
}

/// Petición de varias filas: `(key, original, changes)` de cada una.
pub fn update_many(schema: &str, table: &str, rows: Vec<(Value, Value, Value)>) -> UpdateRowsRequest {
    let rows: Vec<Value> = rows.into_iter().map(|(k, o, c)| serde_json::json!({ "key": k, "original": o, "changes": c })).collect();
    serde_json::from_value(serde_json::json!({ "schema": schema, "table": table, "rows": rows })).unwrap()
}

/// Resultado de una fila.
#[derive(Debug)]
pub struct One {
    pub statement: String,
    pub columns: Vec<ColumnMeta>,
    pub row: Vec<Value>,
}

impl From<UpdateRowsResult> for One {
    fn from(mut r: UpdateRowsResult) -> Self {
        let statement = r.statements.remove(0);
        let (columns, row) = if r.rows.is_empty() { (Vec::new(), Vec::new()) } else { let s = r.rows.remove(0); (s.columns, s.row) };
        Self { statement, columns, row }
    }
}

pub trait UpdateOne {
    fn update_row(&self, req: &UpdateRowsRequest) -> impl std::future::Future<Output = Result<One, AppError>>;
}

impl UpdateOne for Arc<dyn DbSession> {
    async fn update_row(&self, req: &UpdateRowsRequest) -> Result<One, AppError> {
        self.update_rows(req).await.map(One::from)
    }
}

/// Petición con filas editadas, nuevas y borradas: `body` lleva `rows`, `inserts` y/o `deletes` (y `dryRun`).
pub fn changes(schema: &str, table: &str, mut body: Value) -> UpdateRowsRequest {
    body["schema"] = Value::from(schema);
    body["table"] = Value::from(table);
    serde_json::from_value(body).unwrap()
}

/// Recorrido común de altas y bajas en un motor real. `table`: tabla vacía
/// `(id autonumérico PRIMARY KEY, texto NOT NULL, creada con DEFAULT)`. `id_insertable`: si el motor deja
/// dar el valor del autonumérico (SQL Server no, sin IDENTITY_INSERT).
pub async fn alta_y_baja(s: &Arc<dyn DbSession>, database: &str, schema: &str, table: &str, id_insertable: bool) {
    use crate::modules::query::dtos::RunQueryRequest;
    use serde_json::json;
    use tokio_util::sync::CancellationToken;

    let query = |sql: String| RunQueryRequest { database: database.into(), sql, limit: None, offset: 0, timeout_sec: None };
    let column = |sql: &str| {
        let req = query(sql.replace("{t}", table));
        async move { s.run(&req, CancellationToken::new()).await.unwrap().remove(0).rows.into_iter().map(|r| r[0].clone()).collect::<Vec<Value>>() }
    };
    let count = || async { column("SELECT COUNT(*) FROM {t}").await[0].as_i64().unwrap() };

    let a = s.table_access(database, schema, table).await.unwrap();
    assert!(a.can_insert && a.can_delete, "{a:?}");
    let col = |n: &str| a.columns.iter().find(|c| c.name == n).unwrap().clone();
    assert!(col("id").has_default && col("creada").has_default, "{a:?}");
    assert_eq!(col("id").insertable, id_insertable);
    assert!(col("texto").insertable && !col("texto").has_default);

    // Vista previa: sentencias sin tocar nada.
    let preview = s.update_rows(&changes(schema, table, json!({ "inserts": [{ "values": { "texto": "a" } }], "dryRun": true }))).await.unwrap();
    assert!(preview.statements[0].starts_with("INSERT INTO"), "{:?}", preview.statements);
    assert_eq!((preview.inserted, count().await), (0, 0));

    // Dos filas nuevas: el resto de columnas toman su valor por defecto.
    let r = s.update_rows(&changes(schema, table, json!({ "inserts": [{ "values": { "texto": "a" } }, { "values": { "texto": "b" } }] }))).await.unwrap();
    assert_eq!((r.inserted, count().await), (2, 2));
    assert!(column("SELECT creada FROM {t}").await.iter().all(|v| !v.is_null()));

    // Si una falla (NULL en NOT NULL) no se añade ninguna, y el error dice cuál.
    let err = s
        .update_rows(&changes(schema, table, json!({ "inserts": [{ "values": { "texto": "c" } }, { "values": { "texto": null } }] })))
        .await
        .unwrap_err();
    assert_eq!(err.row, Some(1), "{}", err.message);
    assert_eq!(count().await, 2);

    // Borrar, editar y añadir en una transacción.
    let ids = column("SELECT id FROM {t} ORDER BY id").await;
    let r = s
        .update_rows(&changes(
            schema,
            table,
            json!({
                "rows": [{ "key": { "id": ids[1] }, "original": { "texto": "b" }, "changes": { "texto": "B" } }],
                "inserts": [{ "values": { "texto": "d" } }],
                "deletes": [{ "key": { "id": ids[0] } }],
            }),
        ))
        .await
        .unwrap();
    assert_eq!((r.rows.len(), r.inserted, r.deleted), (1, 1, 1));
    assert!(r.statements[0].starts_with("DELETE FROM") && r.statements[2].starts_with("INSERT INTO"), "{:?}", r.statements);
    assert_eq!(column("SELECT texto FROM {t} ORDER BY id").await, vec![json!("B"), json!("d")]);

    // Fila que ya no existe: no se borra nada (ni se guarda lo demás).
    let err = s
        .update_rows(&changes(schema, table, json!({ "inserts": [{ "values": { "texto": "e" } }], "deletes": [{ "key": { "id": ids[0] } }] })))
        .await
        .unwrap_err();
    assert_eq!((err.code.as_deref(), err.row), (Some("ROW_NOT_FOUND"), Some(1)));
    assert_eq!(count().await, 2);
}
