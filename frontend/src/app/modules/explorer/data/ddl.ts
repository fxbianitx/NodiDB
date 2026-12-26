import type { TableSpec } from '../types/catalog.types'
import { indexesOf, relationsOut } from './catalog'

const esc = (s: string) => s.replace(/'/g, "''")

function viewDdl(t: TableSpec): string {
  const kind = t.kind === 'materialized_view' ? 'MATERIALIZED VIEW' : 'OR REPLACE VIEW'
  return `CREATE ${kind} ${t.schema}.${t.name} AS\n${t.definition ?? 'SELECT 1'};\n`
}

/** CREATE TABLE completo con restricciones, índices y comentarios. */
export function buildDdl(t: TableSpec): string {
  if (t.kind !== 'table') return viewDdl(t)
  const lines = t.columns.map((c) => {
    const nullable = c.nullable ? '' : ' NOT NULL'
    const def = c.defaultValue ? ` DEFAULT ${c.defaultValue}` : ''
    return `  ${c.name} ${c.dataType}${def}${nullable}`
  })
  const indexes = indexesOf(t)
  for (const i of indexes.filter((x) => x.isPrimary))
    lines.push(`  CONSTRAINT ${i.name} PRIMARY KEY (${i.columns.join(', ')})`)
  for (const i of indexes.filter((x) => x.isUnique && !x.isPrimary))
    lines.push(`  CONSTRAINT ${i.name} UNIQUE (${i.columns.join(', ')})`)
  for (const r of relationsOut(t))
    lines.push(`  CONSTRAINT ${r.constraintName} FOREIGN KEY (${r.fromColumn}) REFERENCES ${r.toTable} (${r.toColumn})`)

  const parts = [`CREATE TABLE ${t.schema}.${t.name} (\n${lines.join(',\n')}\n);`]
  const secondary = indexes.filter((i) => !i.isUnique)
  if (secondary.length)
    parts.push(secondary.map((i) => `CREATE INDEX ${i.name} ON ${t.schema}.${t.name} USING ${i.method} (${i.columns.join(', ')});`).join('\n'))
  if (t.comment) parts.push(`COMMENT ON TABLE ${t.schema}.${t.name} IS '${esc(t.comment)}';`)
  return `${parts.join('\n\n')}\n`
}
