import type { DatabaseEngine } from '@/app/context/connection/connection.types'
import type { SchemaCatalogData } from '@/app/modules/explorer'
import { quoteName, quotePath } from '@/app/utils/sqlName'
import { SQL_KEYWORDS } from '../constants/sqlKeywords'
import { formatCompactRows } from './rowsLabel'
import { parseTableRefs } from './tableRefs'
import { txt } from '../i18n'

export interface Suggestion {
  label: string
  insertText: string
  kind: 'keyword' | 'schema' | 'table' | 'column'
  detail?: string
  documentation?: string
  sortText: string
}

type CatalogTable = SchemaCatalogData['tables'][number]

/** Busca en el catálogo la tabla a la que apunta una referencia ("orders" o "public.orders"). */
export function resolveTable(catalog: SchemaCatalogData, ref: string, defaultSchema?: string): CatalogTable | undefined {
  const parts = ref.split('.')
  const name = parts[parts.length - 1].toLowerCase()
  const schema = parts.length > 1 ? parts[0].toLowerCase() : undefined
  const matches = catalog.tables.filter((t) => t.name.toLowerCase() === name && (!schema || t.schema.toLowerCase() === schema))
  return matches.find((t) => t.schema === defaultSchema) ?? matches[0]
}

const columnSuggestions = (catalog: SchemaCatalogData, t: CatalogTable, rank: string, engine?: DatabaseEngine): Suggestion[] =>
  (catalog.columns[`${t.schema}.${t.name}`] ?? []).map((c) => ({
    label: c.name,
    insertText: quoteName(c.name, engine),
    kind: 'column',
    detail: `${c.dataType}${c.isPrimaryKey ? ' · PK' : ''}`,
    documentation: `${t.schema}.${t.name}`,
    sortText: `${rank}${c.name}`,
  }))

const tableSuggestion = (t: CatalogTable, defaultSchema?: string, engine?: DatabaseEngine): Suggestion => ({
  label: t.name,
  insertText: quotePath(t.schema === defaultSchema ? [t.name] : [t.schema, t.name], engine),
  kind: 'table',
  detail: `${t.kind === 'table' ? txt.completion.table : txt.completion.view} · ${formatCompactRows(t.estimatedRows)}`,
  documentation: `${t.schema}.${t.name}`,
  sortText: `2${t.name}`,
})

/** Sugerencias según el contexto: "alias." → columnas; "esquema." → tablas; si no, todo. */
export function buildSuggestions(sql: string, qualifier: string | undefined, catalog: SchemaCatalogData, defaultSchema?: string, engine?: DatabaseEngine): Suggestion[] {
  const refs = parseTableRefs(sql)
  const referenced = refs.map((r) => resolveTable(catalog, r.ref, defaultSchema)).filter((t): t is CatalogTable => Boolean(t))

  if (qualifier) {
    const q = qualifier.toLowerCase()
    const hit = refs.find((r) => r.alias?.toLowerCase() === q) ?? refs.find((r) => r.ref.split('.').pop()?.toLowerCase() === q)
    const table = resolveTable(catalog, hit ? hit.ref : q, defaultSchema)
    if (table) return columnSuggestions(catalog, table, '0', engine)
    return catalog.tables.filter((t) => t.schema.toLowerCase() === q).map((t) => ({ ...tableSuggestion(t), insertText: quoteName(t.name, engine) }))
  }

  const schemas = [...new Set(catalog.tables.map((t) => t.schema))].map<Suggestion>((s) => ({
    label: s, insertText: quoteName(s, engine), kind: 'schema', detail: txt.completion.schema, sortText: `3${s}`,
  }))
  const keywords = SQL_KEYWORDS.map<Suggestion>((k) => ({ label: k, insertText: k, kind: 'keyword', sortText: `4${k}` }))
  return [
    ...referenced.flatMap((t) => columnSuggestions(catalog, t, '1', engine)),
    ...catalog.tables.map((t) => tableSuggestion(t, defaultSchema, engine)),
    ...schemas,
    ...keywords,
  ]
}
