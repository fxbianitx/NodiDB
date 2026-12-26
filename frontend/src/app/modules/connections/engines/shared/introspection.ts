import type { Introspection } from '../engine.types'

const lit = (s: string) => `'${s.replace(/'/g, "''")}'`
const ident = (s: string) => `"${s.replace(/"/g, '""')}"`

/** PostgreSQL y compatibles (CockroachDB, Redshift): information_schema + pg_constraint. */
export const POSTGRES_INTROSPECTION: Introspection = {
  structureSql: (schema, table) =>
    `SELECT column_name, data_type, is_nullable, column_default\n  FROM information_schema.columns\n WHERE table_schema = ${lit(schema)} AND table_name = ${lit(table)}\n ORDER BY ordinal_position;`,
  relationsSql: (schema, table) => {
    const rel = lit(`${ident(schema)}.${ident(table)}`)
    return `SELECT conname, pg_get_constraintdef(oid) AS definition\n  FROM pg_constraint\n WHERE contype = 'f'\n   AND (conrelid = ${rel}::regclass\n     OR confrelid = ${rel}::regclass);`
  },
}

/** SQLite: funciones pragma_* consultables con SELECT. */
export const SQLITE_INTROSPECTION: Introspection = {
  structureSql: (schema, table) =>
    `SELECT name, type, "notnull", dflt_value, pk\n  FROM pragma_table_info(${lit(table)}, ${lit(schema)})\n ORDER BY cid;`,
  relationsSql: (schema, table) =>
    `SELECT id, "table" AS references_table, "from", "to", on_update, on_delete\n  FROM pragma_foreign_key_list(${lit(table)}, ${lit(schema)});`,
}

/** MySQL, MariaDB y TiDB: information_schema (la base hace de esquema). */
export const MYSQL_INTROSPECTION: Introspection = {
  structureSql: (schema, table) =>
    `SELECT column_name, column_type, is_nullable, column_default, column_key, extra\n  FROM information_schema.columns\n WHERE table_schema = ${lit(schema)} AND table_name = ${lit(table)}\n ORDER BY ordinal_position;`,
  relationsSql: (schema, table) =>
    `SELECT constraint_name, table_name, column_name, referenced_table_name, referenced_column_name\n  FROM information_schema.key_column_usage\n WHERE referenced_table_name IS NOT NULL\n   AND ((table_schema = ${lit(schema)} AND table_name = ${lit(table)})\n     OR (referenced_table_schema = ${lit(schema)} AND referenced_table_name = ${lit(table)}));`,
}

/** SQL Server: vistas sys.* de la base actual. */
export const MSSQL_INTROSPECTION: Introspection = {
  structureSql: (schema, table) =>
    `SELECT c.name, TYPE_NAME(c.user_type_id) AS type, c.max_length, c.precision, c.scale, c.is_nullable, c.is_identity,\n       OBJECT_DEFINITION(c.default_object_id) AS default_value\n  FROM sys.columns c\n WHERE c.object_id = OBJECT_ID(${lit(`[${schema}].[${table}]`)})\n ORDER BY c.column_id;`,
  relationsSql: (schema, table) => {
    const obj = `OBJECT_ID(${lit(`[${schema}].[${table}]`)})`
    return `SELECT fk.name, OBJECT_NAME(fk.parent_object_id) AS table_name, COL_NAME(f.parent_object_id, f.parent_column_id) AS column_name,\n       OBJECT_NAME(fk.referenced_object_id) AS referenced_table, COL_NAME(f.referenced_object_id, f.referenced_column_id) AS referenced_column\n  FROM sys.foreign_keys fk\n  JOIN sys.foreign_key_columns f ON f.constraint_object_id = fk.object_id\n WHERE fk.parent_object_id = ${obj}\n    OR fk.referenced_object_id = ${obj};`
  },
}

/** DuckDB: funciones de catálogo duckdb_columns() y duckdb_constraints(). */
export const DUCKDB_INTROSPECTION: Introspection = {
  structureSql: (schema, table) =>
    `SELECT column_name, data_type, is_nullable, column_default\n  FROM duckdb_columns()\n WHERE schema_name = ${lit(schema)} AND table_name = ${lit(table)}\n ORDER BY column_index;`,
  relationsSql: (schema, table) =>
    `SELECT constraint_name, table_name, constraint_column_names, referenced_table, referenced_column_names\n  FROM duckdb_constraints()\n WHERE constraint_type = 'FOREIGN KEY' AND schema_name = ${lit(schema)}\n   AND (table_name = ${lit(table)} OR referenced_table = ${lit(table)});`,
}

/** ClickHouse: tablas system.* (no hay claves foráneas; la base hace de esquema). */
export const CLICKHOUSE_INTROSPECTION: Introspection = {
  structureSql: (schema, table) =>
    `SELECT name, type, default_kind, default_expression, is_in_primary_key, comment\n  FROM system.columns\n WHERE database = ${lit(schema)} AND table = ${lit(table)}\n ORDER BY position;`,
  relationsSql: (schema, table) =>
    `SELECT name, engine, primary_key, sorting_key, partition_key\n  FROM system.tables\n WHERE database = ${lit(schema)} AND name = ${lit(table)};`,
}

/** Firebird: tablas de sistema RDB$* (no hay esquemas; los nombres sin comillas se guardan en mayúsculas). */
export const FIREBIRD_INTROSPECTION: Introspection = {
  structureSql: (_schema, table) =>
    `SELECT TRIM(rf.RDB$FIELD_NAME) AS column_name, f.RDB$FIELD_TYPE AS field_type, f.RDB$FIELD_LENGTH AS field_length,
       f.RDB$FIELD_SCALE AS field_scale, rf.RDB$NULL_FLAG AS not_null, rf.RDB$DEFAULT_SOURCE AS default_source
  FROM RDB$RELATION_FIELDS rf
  JOIN RDB$FIELDS f ON f.RDB$FIELD_NAME = rf.RDB$FIELD_SOURCE
 WHERE rf.RDB$RELATION_NAME = ${lit(table)}
 ORDER BY rf.RDB$FIELD_POSITION;`,
  relationsSql: (_schema, table) =>
    `SELECT TRIM(rc.RDB$CONSTRAINT_NAME) AS constraint_name, TRIM(rc.RDB$RELATION_NAME) AS table_name,
       TRIM(s.RDB$FIELD_NAME) AS column_name, TRIM(pk.RDB$RELATION_NAME) AS referenced_table
  FROM RDB$RELATION_CONSTRAINTS rc
  JOIN RDB$REF_CONSTRAINTS ref ON ref.RDB$CONSTRAINT_NAME = rc.RDB$CONSTRAINT_NAME
  JOIN RDB$RELATION_CONSTRAINTS pk ON pk.RDB$CONSTRAINT_NAME = ref.RDB$CONST_NAME_UQ
  JOIN RDB$INDEX_SEGMENTS s ON s.RDB$INDEX_NAME = rc.RDB$INDEX_NAME
 WHERE rc.RDB$CONSTRAINT_TYPE = 'FOREIGN KEY'
   AND (rc.RDB$RELATION_NAME = ${lit(table)} OR pk.RDB$RELATION_NAME = ${lit(table)});`,
}
