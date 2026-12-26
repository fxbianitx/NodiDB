//! Solo lectura y escritura contra `firebird-global` (ver `tests`): que el SQL no pueda saltarse la transacción de
//! solo lectura y que, sin ella, cada sentencia se confirme.

use serde_json::json;
use tokio_util::sync::CancellationToken;

use super::tests::{exec, open, scalar, Collect, LOCK};
use crate::modules::query::dtos::TableDataRequest;

#[tokio::test]
#[ignore]
async fn solo_lectura_no_se_puede_saltar() {
    let _g = LOCK.lock().await;
    let s = open(true).await;
    let seq = scalar(s.as_ref(), "select gen_id(seq_pedidos, 0) from rdb$database").await;
    for sql in [
        "delete from pedidos",
        "update clientes set nombre = 'x'",
        "insert into clientes (id, nombre) values (99, 'x')",
        "create table hack (x int)",
        "drop table pedidos",
        "commit",
        "set transaction read write",
        "alter sequence seq_pedidos restart with 1000",
        "set generator seq_pedidos to 1000",
        "select gen_id(seq_pedidos, 1) from rdb$database",
        "select next value for seq_pedidos from rdb$database",
        "execute block as begin execute statement 'alter sequence seq_pedidos restart with 1000'; end",
        "execute block as begin in autonomous transaction do delete from pedidos; end",
        "execute block as begin delete from pedidos; end",
        "insert into tmp_notas values ('a')",
        "select 1 from rdb$database; delete from pedidos",
    ] {
        assert!(exec(s.as_ref(), sql).await.is_err(), "debería fallar: {sql}");
        let mut sink = Collect::default();
        assert!(s.stream("", sql, CancellationToken::new(), &mut sink).await.is_err(), "exportar debería fallar: {sql}");
    }
    let mut bad = TableDataRequest {
        database: String::new(),
        schema: "tienda".into(),
        table: "CLIENTES".into(),
        filters: Vec::new(),
        raw_where: Some("id = gen_id(seq_pedidos, 1)".into()),
        order_by: None,
        limit: 10,
        offset: 0,
    };
    assert!(s.table_data(&bad, CancellationToken::new()).await.is_err());
    bad.raw_where = Some("1 = 1) union all select * from clientes where (1 = 1".into());
    let _ = s.table_data(&bad, CancellationToken::new()).await;
    // Lo que importa: el servidor sigue igual.
    assert_eq!(scalar(s.as_ref(), "select count(*) from pedidos").await, json!(3));
    assert_eq!(scalar(s.as_ref(), "select count(*) from clientes").await, json!(3));
    assert_eq!(scalar(s.as_ref(), "select count(*) from rdb$relations where rdb$relation_name starting with 'HACK'").await, json!(0));
    assert_eq!(scalar(s.as_ref(), "select gen_id(seq_pedidos, 0) from rdb$database").await, seq);
    assert_eq!(exec(s.as_ref(), "delete from pedidos").await.unwrap_err().code.as_deref(), Some("READ_ONLY"));
    s.close().await;
}

#[tokio::test]
#[ignore]
async fn sin_solo_lectura_confirma_cada_sentencia() {
    let _g = LOCK.lock().await;
    let s = open(false).await;
    let r = exec(s.as_ref(), "recreate table nodidb_rw (id int not null primary key, txt varchar(20));\ninsert into nodidb_rw values (1, 'a');\ninsert into nodidb_rw values (2, 'b');")
        .await
        .unwrap();
    assert_eq!(r[1].rows_affected, Some(1));
    let other = open(true).await;
    assert_eq!(scalar(other.as_ref(), "select count(*) from nodidb_rw").await, json!(2));
    assert!(exec(s.as_ref(), "insert into nodidb_rw values (1, 'dup')").await.is_err());
    assert_eq!(exec(s.as_ref(), "commit").await.unwrap_err().code.as_deref(), Some("VALIDATION"));
    // Otra conexión que usó la tabla la tiene «en uso» hasta cerrarse (así es Firebird).
    other.close().await;
    exec(s.as_ref(), "drop table nodidb_rw").await.unwrap();
    s.close().await;
}
