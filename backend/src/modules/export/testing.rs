//! Ida y vuelta: exportar una tabla a SQL, vaciarla, ejecutar el archivo y volver a exportarla.

use std::sync::Arc;

use tokio_util::sync::CancellationToken;

use super::dtos::{ExportFormat, ExportOptions, ExportRequest};
use super::Export;
use crate::modules::query::dtos::RunQueryRequest;
use crate::modules::shared::ports::DbSession;

/// Devuelve los INSERT, tras comprobar que recrean las mismas filas (`text`: consulta con lo que ve el servidor).
pub async fn round_trip(s: Arc<dyn DbSession>, database: &str, table: &[&str], order: &str, text: &str) -> String {
    let name = table.join(".");
    let path = std::env::temp_dir().join(format!("nodidb-vuelta-{}-{}.sql", name.replace('.', "-"), std::process::id()));
    let request = ExportRequest {
        connection_id: "c".into(),
        export_id: "e".into(),
        database: database.into(),
        sql: format!("select * from {name} order by {order}"),
        format: ExportFormat::Sql,
        path: path.display().to_string(),
        options: ExportOptions { header: true, table: table.iter().map(|t| t.to_string()).collect() },
    };
    let run = |sql: String| {
        let s = s.clone();
        async move {
            let req = RunQueryRequest { database: database.into(), sql: sql.clone(), limit: None, offset: 0, timeout_sec: None };
            s.run(&req, CancellationToken::new()).await.unwrap_or_else(|e| panic!("{}\n{sql}", e.message))
        }
    };
    let export = || async {
        Export { session: s.clone() }.execute(&request, CancellationToken::new(), |_| ()).await.unwrap();
        std::fs::read_to_string(&path).unwrap()
    };
    let before = run(text.into()).await.remove(0).rows;
    let sql = export().await;
    run(format!("delete from {name} where 1 = 1")).await;
    assert!(run(text.into()).await[0].rows.is_empty());
    run(sql.clone()).await;
    assert_eq!(run(text.into()).await[0].rows, before, "{sql}");
    assert_eq!(export().await, sql);
    let _ = std::fs::remove_file(&path);
    sql
}

/// La misma tabla para MySQL, MariaDB y TiDB, que comparten driver.
pub async fn mysql_family(s: Arc<dyn DbSession>) {
    let exec = |sql: &'static str| {
        let s = s.clone();
        async move {
            let req = RunQueryRequest { database: String::new(), sql: sql.into(), limit: None, offset: 0, timeout_sec: None };
            s.run(&req, CancellationToken::new()).await.unwrap()
        }
    };
    exec(
        "drop table if exists nodidb_vuelta;
         create table nodidb_vuelta (id int primary key, j json, t text, b varbinary(20), bi bit(10), d decimal(30, 5), dt datetime(6), ti time(3),
            y year, e enum('a', 'b ñ'), s set('x', 'y'), f double, u bigint unsigned, bo tinyint(1), ts timestamp(6) null, fl float, bl longblob);
         insert into nodidb_vuelta values
            (1, '\"solo texto\"', 'it''s \\\\ \"q\"\\n😀', x'00ff27', b'1010101010', 1234567890123456789012345.12345, '2024-01-02 03:04:05.678901', '-12:30:00.5',
             2024, 'b ñ', 'x,y', 1.5e-7, 18446744073709551615, 1, '2024-01-02 03:04:05.678901', 0.1, x'c3b100'),
            (2, '{\"a\": [1, \"b\\\\\\\\c\"], \"n\": 9007199254740993}', '', '', b'0', 0, null, null, null, null, '', null, null, 0, null, null, ''),
            (3, '\"123\"', null, null, null, null, null, null, null, null, null, null, null, null, null, null, null),
            (4, '[1, 2]', 'null', x'5c', null, -0.00001, '1000-01-01', '838:59:59', 1901, 'a', 'y', -1e300, 0, null, null, -3.4e10, null)",
    )
    .await;
    let text = "select id, quote(j), json_type(j), quote(t), hex(b), bi + 0, quote(d), quote(dt), quote(ti), quote(y), quote(e), quote(s), quote(f), quote(u),
                quote(bo), quote(ts), quote(fl), hex(bl) from nodidb_vuelta order by id";
    round_trip(s.clone(), "", &["nodidb_vuelta"], "id", text).await;
    exec("drop table nodidb_vuelta").await;
}
