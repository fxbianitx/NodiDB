use serde_json::{json, Map, Value};

use super::dtos::{AccessReason, ConnectionAccess, InputKind, NewRow, RowChange, RowDelete, UpdateRowsRequest};
use super::*;

fn col(name: &str, key: bool) -> EditColumn {
    EditColumn { key, ..EditColumn::new(name, "text") }
}

fn table() -> EditableTable {
    EditableTable::new(
        true,
        vec![col("id", true), col("nombre", false), EditColumn { writable: false, ..col("total", false) }, col("activo", false)],
    )
}

fn map(v: Value) -> Map<String, Value> {
    v.as_object().unwrap().clone()
}

fn req(changes: Value, original: Value) -> RowChange {
    RowChange { key: map(json!({ "id": 7 })), original: map(original), changes: map(changes) }
}

fn many(rows: Vec<RowChange>) -> UpdateRowsRequest {
    UpdateRowsRequest { database: String::new(), schema: "public".into(), table: "usuarios".into(), rows, inserts: vec![], deletes: vec![], dry_run: false }
}

fn ok() -> ConnectionAccess {
    ConnectionAccess::writable(Some("app".into()))
}

#[test]
fn decide_si_la_tabla_es_editable() {
    let a = access(&ok(), &table());
    assert!(a.editable);
    assert_eq!(a.key_columns, ["id"]);
    assert_eq!(a.read_only_columns, ["total"]);

    let ro = access(&ConnectionAccess::blocked(AccessReason::ReadOnlySetting, None), &table());
    assert_eq!(ro.reason, Some(AccessReason::ReadOnlySetting));

    let mut view = table();
    view.is_table = false;
    assert_eq!(access(&ok(), &view).reason, Some(AccessReason::NotATable));

    let mut no_pk = table();
    no_pk.columns.iter_mut().for_each(|c| c.key = false);
    assert_eq!(access(&ok(), &no_pk).reason, Some(AccessReason::NoPrimaryKey));

    let mut bin_key = table();
    bin_key.columns[0].key_supported = false;
    assert_eq!(access(&ok(), &bin_key).reason, Some(AccessReason::UnsupportedKey));

    let mut no_grant = table();
    no_grant.columns.iter_mut().for_each(|c| c.can_update = false);
    assert_eq!(access(&ok(), &no_grant).reason, Some(AccessReason::NoPrivileges));
}

#[test]
fn valida_y_ordena_los_cambios() {
    let t = table();
    let a = access(&ok(), &t);
    let p = plan(&req(json!({ "activo": "false", "nombre": null }), json!({ "nombre": "Ana", "activo": true })), &t, &a).unwrap();
    assert_eq!(p.set, vec![("nombre".to_string(), None), ("activo".to_string(), Some("false".to_string()))]);
    assert_eq!(p.key, vec![("id".to_string(), "7".to_string())]);
    assert_eq!(p.new_key, p.key);

    // Cambiar la clave: se busca por la antigua y se relee por la nueva.
    let p = plan(&req(json!({ "id": "8" }), json!({ "id": 7 })), &t, &a).unwrap();
    assert_eq!(p.new_key, vec![("id".to_string(), "8".to_string())]);

    let code = |r: RowChange| plan(&r, &t, &a).unwrap_err().code.unwrap();
    assert_eq!(code(req(json!({}), json!({}))), "VALIDATION");
    assert_eq!(code(req(json!({ "total": "1" }), json!({ "total": 0 }))), "READ_ONLY");
    assert_eq!(code(req(json!({ "nombre": "x" }), json!({}))), "VALIDATION");
    assert_eq!(code(req(json!({ "nada": "x" }), json!({ "nada": 1 }))), "VALIDATION");
    assert_eq!(code(req(json!({ "id": null }), json!({ "id": 7 }))), "VALIDATION");
    let mut sin_clave = req(json!({ "nombre": "x" }), json!({ "nombre": "Ana" }));
    sin_clave.key.clear();
    assert_eq!(code(sin_clave), "VALIDATION");

    let ro = access(&ConnectionAccess::blocked(AccessReason::Replica, None), &t);
    assert_eq!(plan(&req(json!({ "nombre": "x" }), json!({ "nombre": "Ana" })), &t, &ro).unwrap_err().code.unwrap(), "READ_ONLY");
}

#[test]
fn compara_valores_como_los_muestra_la_tabla() {
    assert!(same_value(&json!(1), &json!(1.0)));
    assert!(same_value(&json!({ "a": [1, 2.0] }), &json!({ "a": [1.0, 2] })));
    assert!(!same_value(&json!("1"), &json!(1)));
    assert!(!same_value(&json!(null), &json!("")));
    assert!(!same_value(&json!(1.5), &json!(1)));
}

#[test]
fn detecta_conflictos_y_filas_perdidas() {
    let t = table();
    let p = plan(&req(json!({ "nombre": "Eva" }), json!({ "nombre": "Ana" })), &t, &access(&ok(), &t)).unwrap();
    let cols: Vec<String> = ["id", "nombre", "total", "activo"].map(String::from).to_vec();
    assert!(check_current(&p, &cols, &[vec![json!(7), json!("Ana"), json!(0), json!(true)]]).is_ok());
    let err = check_current(&p, &cols, &[vec![json!(7), json!("Luis"), json!(0), json!(true)]]).unwrap_err();
    assert_eq!(err.code.as_deref(), Some("CONFLICT"));
    assert!(err.message.contains("«Luis»"));
    assert_eq!(check_current(&p, &cols, &[]).unwrap_err().code.as_deref(), Some("ROW_NOT_FOUND"));
    let two = vec![vec![json!(7), json!("Ana"), json!(0), json!(true)]; 2];
    assert_eq!(check_current(&p, &cols, &two).unwrap_err().code.as_deref(), Some("ROW_NOT_UNIQUE"));
    assert!(check_updated(1).is_ok());
    assert!(check_updated(0).is_err() && check_updated(2).is_err());
}

#[test]
fn escribe_la_sentencia_para_mostrar() {
    let t = table();
    let r = req(json!({ "nombre": "O'Hara", "activo": null }), json!({ "nombre": "Ana", "activo": true }));
    let p = plan(&r, &t, &access(&ok(), &t)).unwrap();
    let sql = shown_statement("\"public\".\"usuarios\"", &p, &r.key, |s| format!("\"{s}\""), |s| format!("'{}'", s.replace('\'', "''")));
    assert_eq!(sql, "UPDATE \"public\".\"usuarios\"\nSET \"nombre\" = 'O''Hara',\n    \"activo\" = NULL\nWHERE \"id\" = 7;");
}

#[test]
fn valida_varias_filas_y_dice_cual_falla() {
    let t = table();
    let a = access(&ok(), &t);
    let mut otra = req(json!({ "nombre": "Eva" }), json!({ "nombre": "Ana" }));
    otra.key = map(json!({ "id": 8 }));
    let ps = batch(&many(vec![req(json!({ "nombre": "Eva" }), json!({ "nombre": "Ana" })), otra.clone()]), &t, &a).unwrap().updates;
    assert_eq!(ps.len(), 2);
    assert_eq!(ps[1].key, vec![("id".to_string(), "8".to_string())]);

    let err = batch(&many(vec![otra.clone(), req(json!({ "total": "1" }), json!({ "total": 0 }))]), &t, &a).unwrap_err();
    assert_eq!((err.code.as_deref(), err.row), (Some("READ_ONLY"), Some(1)));
    let err = batch(&many(vec![otra.clone(), otra]), &t, &a).unwrap_err();
    assert_eq!((err.code.as_deref(), err.row), (Some("VALIDATION"), Some(1)));
    assert_eq!(batch(&many(vec![]), &t, &a).unwrap_err().code.as_deref(), Some("VALIDATION"));
}

#[test]
fn elige_el_editor_de_cada_columna() {
    let k = |t: &str| input_kind(t);
    assert_eq!(k("timestamp with time zone"), InputKind::DateTimeTz);
    assert_eq!(k("timestamp without time zone"), InputKind::DateTime);
    assert_eq!(k("datetime(3)"), InputKind::DateTime);
    assert_eq!(k("date"), InputKind::Date);
    assert_eq!(k("time without time zone"), InputKind::Time);
    assert_eq!(k("time with time zone"), InputKind::Text);
    assert_eq!(k("jsonb"), InputKind::Json);
    assert_eq!(k("numeric(10,2)"), InputKind::Number);
    assert_eq!(k("bigint"), InputKind::Number);
    assert_eq!(k("boolean"), InputKind::Boolean);
    assert_eq!(k("varchar(20)"), InputKind::Text);
    assert_eq!(k("point"), InputKind::Text);

    let e = EditColumn::new("estado", "text").with_options(Some(vec!["a".into(), "b".into()]));
    assert_eq!(e.input, InputKind::Enum);
    let b = EditColumn::new("activo", "boolean").with_options(Some(vec!["true".into(), "false".into()]));
    assert_eq!(b.input, InputKind::Boolean);
    assert_eq!(EditColumn::new("activo", "bool").with_options(None).input, InputKind::Text);

    let a = access(&ok(), &EditableTable::new(true, vec![EditColumn { nullable: false, ..e }]));
    assert_eq!(a.columns[0].input, InputKind::Enum);
    assert!(!a.columns[0].nullable);
    assert_eq!(a.columns[0].options.as_deref(), Some(&["a".to_string(), "b".to_string()][..]));
}

#[test]
fn anade_y_borra_filas_en_orden() {
    let t = table();
    let a = access(&ok(), &t);
    assert!(a.can_insert && a.can_delete);
    let mut r = many(vec![req(json!({ "nombre": "Eva" }), json!({ "nombre": "Ana" }))]);
    r.inserts = vec![NewRow { values: map(json!({ "activo": "true", "nombre": null })) }, NewRow { values: Map::new() }];
    r.deletes = vec![RowDelete { key: map(json!({ "id": 9 })) }];
    let b = batch(&r, &t, &a).unwrap();
    // Columnas en el orden de la tabla, no en el de la petición.
    assert_eq!(b.inserts[0].values, vec![("nombre".to_string(), None), ("activo".to_string(), Some("true".to_string()))]);
    // Se borra primero, se edita y se añade al final; cada paso conserva su posición en la petición.
    let order: Vec<(usize, &str)> = b
        .steps()
        .iter()
        .map(|(i, s)| (*i, match s { Step::Delete(_) => "delete", Step::Update(_) => "update", Step::Insert(_) => "insert" }))
        .collect();
    assert_eq!(order, [(3, "delete"), (0, "update"), (1, "insert"), (2, "insert")]);
    let q = |s: &str| format!("\"{s}\"");
    let lit = |s: &str| format!("'{}'", s.replace('\'', "''"));
    let sql = b.statements("\"t\"", &r, "DEFAULT VALUES", q, lit);
    assert_eq!(sql[0], "DELETE FROM \"t\"\nWHERE \"id\" = 9;");
    assert_eq!(sql[2], "INSERT INTO \"t\" (\"nombre\", \"activo\")\nVALUES (NULL, 'true');");
    assert_eq!(sql[3], "INSERT INTO \"t\" DEFAULT VALUES;");
}

#[test]
fn rechaza_altas_y_bajas_que_no_se_pueden_hacer() {
    let t = table();
    let a = access(&ok(), &t);
    // Columna generada: no se puede dar al añadir.
    let mut r = many(vec![]);
    r.inserts = vec![NewRow { values: map(json!({ "total": "3" })) }];
    let err = batch(&r, &t, &a).unwrap_err();
    assert_eq!((err.code.as_deref(), err.row), (Some("READ_ONLY"), Some(0)));
    // Editar y borrar la misma fila.
    let mut r = many(vec![req(json!({ "nombre": "Eva" }), json!({ "nombre": "Ana" }))]);
    r.deletes = vec![RowDelete { key: map(json!({ "id": 7 })) }];
    let err = batch(&r, &t, &a).unwrap_err();
    assert_eq!((err.code.as_deref(), err.row), (Some("VALIDATION"), Some(1)));
    // Sin permiso DELETE, o con la conexión en solo lectura.
    let mut sin_borrar = table();
    sin_borrar.can_delete = false;
    let mut r = many(vec![]);
    r.deletes = vec![RowDelete { key: map(json!({ "id": 7 })) }];
    let err = batch(&r, &sin_borrar, &access(&ok(), &sin_borrar)).unwrap_err();
    assert_eq!(err.code.as_deref(), Some("READ_ONLY"));
    assert!(err.message.contains("borrar"));
    let ro = access(&ConnectionAccess::blocked(AccessReason::ReadOnlySetting, None), &t);
    assert!(!ro.can_insert && !ro.can_delete);
    assert_eq!(batch(&r, &t, &ro).unwrap_err().message, AccessReason::ReadOnlySetting.message().to_string());
    // Sin permiso UPDATE en ninguna columna se puede seguir añadiendo y borrando.
    let mut solo_alta = table();
    solo_alta.columns.iter_mut().for_each(|c| c.can_update = false);
    let a = access(&ok(), &solo_alta);
    assert!(!a.editable && a.can_insert && a.can_delete);
    // Falta la clave al borrar.
    let mut r = many(vec![]);
    r.deletes = vec![RowDelete { key: Map::new() }];
    assert_eq!(batch(&r, &t, &access(&ok(), &t)).unwrap_err().code.as_deref(), Some("VALIDATION"));
}
