//! Orden del visor de tabla. Sin `ORDER BY` la base devuelve las filas en su orden físico (en PostgreSQL las
//! filas actualizadas se mueven al final) y la paginación con OFFSET no es estable. Por eso:
//! - por defecto, clave primaria ascendente;
//! - al ordenar por una columna, la clave primaria queda como desempate;
//! - sin clave primaria, la columna de respaldo del motor (`rowid` en SQLite), si la hay.

use super::dtos::OrderBy;
use crate::modules::explorer::dtos::ColumnInfo;

/// Términos de `ORDER BY` (columna, descendente) en orden de prioridad.
pub fn order_terms(order_by: Option<&OrderBy>, columns: &[ColumnInfo], fallback: Option<&str>) -> Vec<(String, bool)> {
    let mut terms: Vec<(String, bool)> = Vec::new();
    if let Some(o) = order_by {
        terms.push((o.column.clone(), o.direction.eq_ignore_ascii_case("desc")));
    }
    let pk: Vec<&str> = columns.iter().filter(|c| c.is_primary_key).map(|c| c.name.as_str()).collect();
    let tiebreak: Vec<&str> = if pk.is_empty() { fallback.into_iter().collect() } else { pk };
    for col in tiebreak {
        if !terms.iter().any(|(c, _)| c == col) {
            terms.push((col.to_string(), false));
        }
    }
    terms
}

/// ` ORDER BY "a" DESC, "id"` (vacío si no hay términos). `ident` cita el identificador según el motor.
pub fn order_clause(terms: &[(String, bool)], ident: impl Fn(&str) -> String) -> String {
    if terms.is_empty() {
        return String::new();
    }
    let parts: Vec<String> = terms.iter().map(|(c, desc)| format!("{}{}", ident(c), if *desc { " DESC" } else { "" })).collect();
    format!(" ORDER BY {}", parts.join(", "))
}

#[cfg(test)]
mod tests {
    use super::*;

    fn col(name: &str, pk: bool) -> ColumnInfo {
        ColumnInfo { name: name.into(), is_primary_key: pk, ..Default::default() }
    }

    #[test]
    fn por_defecto_clave_primaria_y_desempate() {
        let cols = [col("id", true), col("name", false)];
        let q = |s: &str| format!("\"{s}\"");
        assert_eq!(order_clause(&order_terms(None, &cols, None), q), " ORDER BY \"id\"");
        let by_name = OrderBy { column: "name".into(), direction: "desc".into() };
        assert_eq!(order_clause(&order_terms(Some(&by_name), &cols, None), q), " ORDER BY \"name\" DESC, \"id\"");
        let by_id = OrderBy { column: "id".into(), direction: "desc".into() };
        assert_eq!(order_clause(&order_terms(Some(&by_id), &cols, None), q), " ORDER BY \"id\" DESC");
        // Sin clave primaria: respaldo del motor, o nada.
        let nopk = [col("a", false)];
        assert_eq!(order_clause(&order_terms(None, &nopk, Some("rowid")), q), " ORDER BY \"rowid\"");
        assert_eq!(order_clause(&order_terms(None, &nopk, None), q), "");
        // Clave compuesta: todas sus columnas, en orden.
        let comp = [col("order_id", true), col("product_id", true), col("qty", false)];
        assert_eq!(order_clause(&order_terms(None, &comp, None), q), " ORDER BY \"order_id\", \"product_id\"");
    }
}
