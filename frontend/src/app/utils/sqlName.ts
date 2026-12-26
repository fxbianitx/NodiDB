import type { DatabaseEngine } from '@/app/context/connection/connection.types'

type Quotes = [open: string, close: string]

const DOUBLE: Quotes = ['"', '"']
const BACKTICK: Quotes = ['`', '`']
const QUOTES: Partial<Record<DatabaseEngine, Quotes>> = {
  mysql: BACKTICK, mariadb: BACKTICK, tidb: BACKTICK, clickhouse: BACKTICK, bigquery: BACKTICK,
  mssql: ['[', ']'],
}

/** Sin comillas, estos motores pasan el nombre a minúsculas (o a mayúsculas) y no encontrarían `User`. */
const LOWER = /^[a-z_][a-z0-9_]*$/
const UPPER = /^[A-Z][A-Z0-9_$]*$/
const ANY_CASE = /^[A-Za-z_][A-Za-z0-9_]*$/
const PLAIN: Partial<Record<DatabaseEngine, RegExp>> = {
  postgres: LOWER, cockroachdb: LOWER, redshift: LOWER, oracle: UPPER, snowflake: UPPER, firebird: UPPER,
}

/** Palabras que algún motor no admite como nombre sin comillas. De más no pasa nada: ponerlas siempre es válido. */
const RESERVED = new Set(
  ('add all alter analyze and any array as asc between both by case cast check collate column constraint create cross cube current_date '
    + 'current_role current_time current_timestamp current_user cursor database default deferrable delete desc distinct do double drop else end '
    + 'except exists external false fetch file float for foreign from full function grant group grouping groups having identity if ignore in index '
    + 'inner insert int integer intersect interval into is join key keys lateral leading left like limit lines load localtime localtimestamp lock match '
    + 'merge natural no not null numeric of offset on only open option or order outer over partition percent placing plan position precision primary '
    + 'proc procedure range rank read real recursive references release rename replace returning revoke right role row row_number rows rule schema '
    + 'select session_user set show some symmetric system table then time timestamp to trailing transaction trigger true truncate type union unique '
    + 'update usage use user using value values varchar view when where while window with write year').split(' '),
)

/** Nombre para escribir en SQL: con las comillas del motor solo si las necesita (`"Año fiscal"`, `` `order` ``, `[User]`). */
export function quoteName(name: string, engine?: DatabaseEngine): string {
  const plain = (engine && PLAIN[engine]) ?? (engine ? ANY_CASE : LOWER)
  if (plain.test(name) && !RESERVED.has(name.toLowerCase())) return name
  const [open, close] = (engine && QUOTES[engine]) ?? DOUBLE
  return open + name.split(close).join(close + close) + close
}

/** En estos motores la barra invertida, dentro de un texto, escapa el carácter siguiente. */
const BACKSLASH: DatabaseEngine[] = ['mysql', 'mariadb', 'tidb', 'clickhouse']

/** Texto como literal SQL del motor: `'it''s'`, `N'ñ'` en SQL Server. */
export function quoteText(value: string, engine?: DatabaseEngine): string {
  const escaped = engine && BACKSLASH.includes(engine) ? value.replace(/\\/g, '\\\\') : value
  return `${engine === 'mssql' ? 'N' : ''}'${escaped.replace(/'/g, "''")}'`
}

/** `esquema.tabla`, cada parte con sus comillas si hacen falta. Sin las partes vacías (motores sin esquemas). */
export const quotePath = (parts: string[], engine?: DatabaseEngine): string => parts.filter(Boolean).map((p) => quoteName(p, engine)).join('.')
