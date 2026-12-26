import { cellToText, type LookupOption } from '@/app/modules/results'
import { cancelRead, getTableData } from '../services/tableViewerService'
import type { TableFilter, TableViewerTarget } from '../types/table-viewer.types'

/** Cuántos valores se ofrecen como máximo (lo demás se encuentra escribiendo). */
const LIMIT = 50
const TEXT_TYPE = /char|text|string|name|citext|nvarchar|varchar/i
/** Nombres que suelen describir la fila («nombre», «email»…): se prefieren para la etiqueta. */
const LABEL_NAMES = /^(name|nombre|title|titulo|título|label|description|descripcion|descripción|email|correo|username|usuario|code|codigo|código)$/i

/** Columna que mejor describe la fila: un texto con nombre conocido o, si no, el primer texto. */
export function labelColumn(columns: { name: string; dataType: string }[], key: string): string | null {
  const texts = columns.filter((c) => c.name !== key && TEXT_TYPE.test(c.dataType))
  return (texts.find((c) => LABEL_NAMES.test(c.name)) ?? texts[0])?.name ?? null
}

/** Une resultados sin repetir valores, en orden. */
export function mergeOptions(lists: LookupOption[][], limit = LIMIT): LookupOption[] {
  const seen = new Set<string>()
  const out: LookupOption[] = []
  for (const o of lists.flat()) {
    if (seen.has(o.value)) continue
    seen.add(o.value)
    out.push(o)
    if (out.length >= limit) break
  }
  return out
}

/**
 * Lista de valores de una clave foránea: los de la columna referenciada que contienen lo escrito (o cuya
 * columna descriptiva lo contiene), con esa descripción al lado. Usa la misma lectura paginada que la tabla.
 */
export function foreignKeyLookup(ref: TableViewerTarget, column: string) {
  let label: string | null | undefined
  /** Lecturas de la búsqueda en marcha: al escribir otra letra ya no hacen falta. */
  let running: string[] = []
  const fetch = async (filters: Omit<TableFilter, 'id'>[]): Promise<LookupOption[]> => {
    const runId = crypto.randomUUID()
    running.push(runId)
    const res = await getTableData({
      runId,
      ...ref,
      filters: filters.map((f, i) => ({ ...f, id: String(i) })),
      rawWhere: null,
      orderBy: { column, direction: 'asc' },
      limit: LIMIT,
      offset: 0,
    }).finally(() => (running = running.filter((id) => id !== runId)))
    const cols = res.result.columns
    if (label === undefined) label = labelColumn(cols, column)
    const at = cols.findIndex((c) => c.name === column)
    const lt = label ? cols.findIndex((c) => c.name === label) : -1
    if (at < 0) return []
    return res.result.rows
      .filter((r) => r[at] !== null && r[at] !== undefined)
      .map((r) => ({ value: cellToText(r[at]), ...(lt >= 0 && r[lt] !== null && { label: cellToText(r[lt]) }) }))
  }
  return async (search: string): Promise<LookupOption[]> => {
    running.forEach(cancelRead)
    const q = search.trim()
    if (!q) return fetch([])
    const like = (c: string) => ({ column: c, operator: 'ILIKE' as const, value: `%${q}%` })
    // La columna descriptiva se conoce tras la primera lectura: hasta entonces, solo por la clave.
    if (label === undefined) await fetch([]).catch(() => [])
    const lists = await Promise.all([fetch([like(column)]), label ? fetch([like(label)]) : Promise.resolve([])])
    return mergeOptions(lists)
  }
}
