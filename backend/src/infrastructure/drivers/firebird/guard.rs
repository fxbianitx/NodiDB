//! Guardián de solo lectura. La transacción `read_only` de Firebird ya bloquea DML, DDL, COMMIT y las transacciones
//! autónomas, pero las secuencias no son transaccionales y se escapan: `ALTER SEQUENCE`, `SET GENERATOR`,
//! `GEN_ID(s, n)`, `NEXT VALUE FOR` y `EXECUTE STATEMENT '…'` (que puede ejecutar cualquiera de las anteriores).
//! Por eso, con solo lectura: solo se admiten consultas y procedimientos (por el tipo que da el servidor al
//! preparar) y se rechazan esas construcciones en el texto. El servidor ya rechaza varias sentencias juntas.

use rsfbclient::StmtType;

use super::errors::read_only;
use super::lexer::{tokens, Kind, Token};
use crate::modules::shared::errors::AppError;
use crate::modules::shared::i18n::t;

/// Control de transacciones: cada sentencia va en su propia transacción, así que nunca se admite.
pub fn check_type(ty: StmtType, read_only_mode: bool) -> Result<(), AppError> {
    let what = match ty {
        StmtType::Commit | StmtType::Rollback | StmtType::StartTrans | StmtType::Savepoint => {
            return Err(AppError::new(
                t!("driver.nodiDBCommitsEachStatementSeparatelyCommit"),
            )
            .with_code("VALIDATION"))
        }
        StmtType::Select | StmtType::SelectForUpd | StmtType::ExecProcedure => return Ok(()),
        StmtType::Insert | StmtType::Update | StmtType::Delete => t!("driver.changingData"),
        StmtType::Ddl => t!("driver.changingTheStructureDdl"),
        StmtType::SetGenerator => t!("driver.changingASequence"),
        StmtType::GetSegment | StmtType::PutSegment => t!("driver.readingOrWritingBLOBsBySegments"),
    };
    if read_only_mode {
        return Err(read_only(what));
    }
    Ok(())
}

/// Busca en el texto lo que escribe fuera de la transacción. Solo se llama con solo lectura.
pub fn check_text(sql: &str) -> Result<(), AppError> {
    let t: Vec<Token> = tokens(sql);
    let is = |i: usize, w: &str| t.get(i).is_some_and(|tk| tk.is(sql, w));
    let sym = |i: usize, s: &str| t.get(i).is_some_and(|tk| tk.kind == Kind::Sym && tk.text(sql) == s);
    for i in 0..t.len() {
        if is(i, "EXECUTE") && is(i + 1, "STATEMENT") {
            return Err(read_only("EXECUTE STATEMENT".into()));
        }
        if is(i, "NEXT") && is(i + 1, "VALUE") && is(i + 2, "FOR") {
            return Err(read_only(t!("driver.advancingASequenceNextValueFor")));
        }
        if is(i, "GEN_ID") {
            // Solo GEN_ID(nombre, 0): leer el valor actual sin cambiarlo.
            let name = t.get(i + 2).is_some_and(|tk| matches!(tk.kind, Kind::Word | Kind::Quoted));
            let zero = t.get(i + 4).is_some_and(|tk| tk.kind == Kind::Word && tk.text(sql).bytes().all(|b| b == b'0'));
            if !(sym(i + 1, "(") && name && sym(i + 3, ",") && zero && sym(i + 5, ")")) {
                return Err(read_only(t!("driver.advancingASequenceGenIdWith")));
            }
        }
    }
    Ok(())
}

/// Consulta para exportar o para los agentes: una sola sentencia de lectura, envuelta en una subconsulta
/// (un COMMIT, DDL o EXECUTE BLOCK ahí dentro es un error de sintaxis).
pub fn read_only_query(sql: &str) -> Result<String, AppError> {
    let body = sql.trim().trim_end_matches(|c: char| c == ';' || c.is_whitespace());
    if body.is_empty() {
        return Err(AppError::new(t!("driver.theresNoQueryToRun")).with_code("VALIDATION"));
    }
    check_text(body)?;
    Ok(format!("SELECT * FROM (\n{body}\n)"))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn rechaza_secuencias_y_execute_statement() {
        for ok in [
            "select gen_id(seq_pedidos, 0) from rdb$database",
            "select GEN_ID ( \"Seq\" , 0 ) from rdb$database",
            "select 'gen_id(s, 1)' from rdb$database -- next value for s",
            "select * from clientes where nombre = 'execute statement'",
        ] {
            assert!(check_text(ok).is_ok(), "debería admitir: {ok}");
        }
        for bad in [
            "select gen_id(seq_pedidos, 1) from rdb$database",
            "select gen_id(seq_pedidos, -1) from rdb$database",
            "select gen_id(seq_pedidos, 0 + 1) from rdb$database",
            "select next value for seq_pedidos from rdb$database",
            "execute block as begin execute statement 'alter sequence s restart with 1'; end",
            "execute block as begin execute /* x */ statement 'x'; end",
        ] {
            assert!(check_text(bad).is_err(), "debería rechazar: {bad}");
        }
    }

    #[test]
    fn tipos_admitidos() {
        assert!(check_type(StmtType::Select, true).is_ok());
        assert!(check_type(StmtType::ExecProcedure, true).is_ok());
        assert!(check_type(StmtType::Ddl, true).is_err());
        assert!(check_type(StmtType::SetGenerator, true).is_err());
        assert!(check_type(StmtType::Insert, true).is_err());
        assert!(check_type(StmtType::Ddl, false).is_ok());
        assert!(check_type(StmtType::Commit, false).is_err());
    }

    #[test]
    fn envuelve_para_exportar() {
        assert_eq!(read_only_query("select 1 from rdb$database;").unwrap(), "SELECT * FROM (\nselect 1 from rdb$database\n)");
        assert!(read_only_query("select next value for s from rdb$database").is_err());
        assert!(read_only_query(" ; ").is_err());
    }
}
