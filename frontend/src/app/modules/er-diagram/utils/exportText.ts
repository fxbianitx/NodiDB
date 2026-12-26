import type { ErColumn, ErRelation, SchemaGraph } from '../types/er.types'
import type { DatabaseEngine } from '@/app/context/connection/connection.types'
import { quoteName, quotePath } from '@/app/utils/sqlName'
import { shortName } from './describe'

/**
 * Exportaciones en texto del diagrama (solo las tablas y relaciones que incluye):
 * Mermaid (se ve en GitHub, GitLab y Notion), DBML (dbdiagram.io) y SQL de creación.
 */
export type TextFormat = 'mermaid' | 'dbml' | 'sql'

export const TEXT_FORMATS: Record<TextFormat, { label: string; ext: string; mime: string }> = {
  mermaid: { label: 'Mermaid', ext: 'mmd', mime: 'text/plain' },
  dbml: { label: 'DBML', ext: 'dbml', mime: 'text/plain' },
  sql: { label: 'SQL (CREATE TABLE)', ext: 'sql', mime: 'application/sql' },
}

const tablesOnly = (g: SchemaGraph) => g.tables.filter((t) => t.kind === 'table')

/** Esquema y nombre de una tabla por su id (`esquema.tabla`; el nombre puede llevar puntos). */
const partsOf = (g: SchemaGraph, id: string): string[] => {
  const t = g.tables.find((x) => x.id === id)
  return t ? [t.schema, t.name] : id.split('.')
}

/** Mermaid no admite espacios ni paréntesis en el tipo: `character varying(120)` → `varchar`. */
const mermaidType = (t: string) =>
  t.replace(/character varying/g, 'varchar').replace(/timestamp with time zone/g, 'timestamptz').replace(/\(.*\)/, '').trim().replace(/\W+/g, '_')
/** Una tabla puede ir entre comillas. */
const mermaidTable = (name: string) => (/^[A-Za-z_][\w-]*$/.test(name) ? name : `"${name.replace(/"/g, "'")}"`)
/** Una columna no: letras y cifras (también con acento), y lo demás como `_`. */
const mermaidColumn = (name: string) => name.replace(/[^\p{L}\p{N}_-]+/gu, '_').replace(/^(?=[^\p{L}_])/u, '_')

function mermaid(g: SchemaGraph): string {
  const out = ['erDiagram']
  const nameOf = (id: string) => mermaidTable(partsOf(g, id).pop() ?? shortName(id))
  for (const t of tablesOnly(g)) {
    out.push(`  ${mermaidTable(t.name)} {`)
    for (const c of t.columns) out.push(`    ${mermaidType(c.dataType)} ${mermaidColumn(c.name)}${c.isPrimaryKey ? ' PK' : c.isForeignKey ? ' FK' : ''}`)
    out.push('  }')
  }
  // Padre a la izquierda: "||" uno (o "|o" cero o uno si la FK admite NULL); hija: "o{" muchos (u "o|" si es 1 a 1).
  for (const r of g.relations)
    out.push(`  ${nameOf(r.toTable)} ${r.nullable ? '|o' : '||'}--${r.unique ? 'o|' : 'o{'} ${nameOf(r.fromTable)} : "${r.columns.map((c) => c.from).join(', ').replace(/"/g, "'")}"`)
  return out.join('\n') + '\n'
}

const dbmlName = (n: string) => (/^[A-Za-z_]\w*$/.test(n) ? n : `"${n.replace(/"/g, '\\"')}"`)
const dbmlPath = (parts: string[]) => parts.filter(Boolean).map(dbmlName).join('.')
/** `tabla.columna` o, si la clave es compuesta, `tabla.(a, b)`. */
const dbmlEnd = (table: string[], columns: string[]) =>
  columns.length > 1 ? `${dbmlPath(table)}.(${columns.map(dbmlName).join(', ')})` : dbmlPath([...table, ...columns])
const dbmlType = (t: string) => (/[\s(),]/.test(t) ? `"${t}"` : t)
const dbmlSettings = (c: ErColumn) => {
  const s = [c.isPrimaryKey && 'pk', !c.nullable && !c.isPrimaryKey && 'not null'].filter(Boolean)
  return s.length ? ` [${s.join(', ')}]` : ''
}

function dbml(g: SchemaGraph): string {
  const out: string[] = []
  for (const t of tablesOnly(g)) {
    out.push(`Table ${dbmlPath([t.schema, t.name])} {`)
    for (const c of t.columns) out.push(`  ${dbmlName(c.name)} ${dbmlType(c.dataType)}${dbmlSettings(c)}`)
    out.push('}', '')
  }
  // ">" muchos a uno; "-" uno a uno.
  for (const r of g.relations)
    out.push(`Ref ${dbmlName(r.constraintName)}: ${dbmlEnd(partsOf(g, r.fromTable), r.columns.map((c) => c.from))} ${r.unique ? '-' : '>'} ${dbmlEnd(partsOf(g, r.toTable), r.columns.map((c) => c.to))}`)
  return out.join('\n') + '\n'
}

function sql(g: SchemaGraph, engine?: DatabaseEngine): string {
  const q = (name: string) => quoteName(name, engine)
  const path = (id: string) => quotePath(partsOf(g, id), engine)
  const fk = (r: ErRelation) =>
    `ALTER TABLE ${path(r.fromTable)} ADD CONSTRAINT ${q(r.constraintName)} FOREIGN KEY (${r.columns.map((c) => q(c.from)).join(', ')}) REFERENCES ${path(r.toTable)} (${r.columns.map((c) => q(c.to)).join(', ')});`
  const out: string[] = []
  for (const t of tablesOnly(g)) {
    const pk = t.columns.filter((c) => c.isPrimaryKey).map((c) => q(c.name))
    const lines = t.columns.map((c) => `  ${q(c.name)} ${c.dataType}${c.nullable ? '' : ' NOT NULL'}`)
    if (pk.length) lines.push(`  PRIMARY KEY (${pk.join(', ')})`)
    out.push(`CREATE TABLE ${quotePath([t.schema, t.name], engine)} (\n${lines.join(',\n')}\n);`, '')
  }
  // Las FK van al final: así el orden de las tablas no importa (ni siquiera con ciclos).
  out.push(...g.relations.map(fk))
  return out.join('\n') + '\n'
}

/** `engine`: para escribir los nombres del SQL con sus comillas. */
export function exportText(format: TextFormat, graph: SchemaGraph, engine?: DatabaseEngine): string {
  if (format === 'mermaid') return mermaid(graph)
  if (format === 'dbml') return dbml(graph)
  return sql(graph, engine)
}
