import type { Monaco } from '@monaco-editor/react'
import type { editor, Position } from 'monaco-editor'
import { useEffect, useRef } from 'react'
import { defaultSchemaOf, getConnectionById } from '@/app/modules/connections'
import { useSchemaCatalog } from '@/app/modules/explorer'
import { buildSuggestions, resolveTable, type Suggestion } from '../utils/completion'
import { parseTableRefs, qualifierBefore } from '../utils/tableRefs'

const KIND_NAMES = { keyword: 'Keyword', schema: 'Module', table: 'Class', column: 'Field' } as const

interface Options {
  connectionId?: string
  engine?: string
  database?: string
}

/** Proveedor de autocompletado SQL basado en el catálogo del explorer. */
export function useSqlCompletion({ connectionId, engine, database }: Options) {
  const catalog = useSchemaCatalog(connectionId ?? null, { engine, database })
  const catalogRef = useRef(catalog)
  catalogRef.current = catalog
  const connectionRef = useRef(connectionId)
  connectionRef.current = connectionId
  const disposable = useRef<{ dispose: () => void } | null>(null)

  useEffect(() => {
    void catalog.ensureLoaded()
  }, [connectionId, catalog.ensureLoaded]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => () => disposable.current?.dispose(), [])

  const connectionEngine = () => (connectionRef.current ? getConnectionById(connectionRef.current)?.engine : undefined)

  const register = (monaco: Monaco) => {
    disposable.current?.dispose()
    disposable.current = monaco.languages.registerCompletionItemProvider('sql', {
      triggerCharacters: ['.', ' '],
      provideCompletionItems: async (model: editor.ITextModel, position: Position) => {
        const word = model.getWordUntilPosition(position)
        const range = { startLineNumber: position.lineNumber, endLineNumber: position.lineNumber, startColumn: word.startColumn, endColumn: word.endColumn }
        const sql = model.getValue()
        const before = model.getValueInRange({ startLineNumber: 1, startColumn: 1, endLineNumber: position.lineNumber, endColumn: position.column })
        const qualifier = qualifierBefore(before)
        // Si ya se abrió la comilla (y el editor puso la de cierre), la sugerencia las sustituye: trae las suyas.
        const open = /["`[]/.exec(model.getValueInRange({ ...range, startColumn: Math.max(1, range.startColumn - 1), endColumn: range.startColumn }))?.[0] ?? ''
        const closed = /["`\]]/.test(model.getValueInRange({ ...range, startColumn: range.endColumn, endColumn: range.endColumn + 1 }))
        const whole = open ? { ...range, startColumn: range.startColumn - 1, endColumn: range.endColumn + (closed ? 1 : 0) } : range

        // Carga bajo demanda las columnas de las tablas mencionadas en el SQL.
        const api = catalogRef.current
        const snap = api.getSnapshot()
        const defaultSchema = defaultSchemaOf(connectionRef.current)
        const wanted = parseTableRefs(sql).map((r) => resolveTable(snap, r.ref, defaultSchema)).filter((t) => t !== undefined)
        await Promise.all(wanted.map((t) => api.ensureColumns(t.schema, t.name)))

        const items: Suggestion[] = buildSuggestions(sql, qualifier, catalogRef.current.getSnapshot(), defaultSchema, connectionEngine())
        return {
          suggestions: items.map((s) => ({
            label: s.label,
            kind: monaco.languages.CompletionItemKind[KIND_NAMES[s.kind]],
            insertText: s.insertText,
            detail: s.detail,
            documentation: s.documentation,
            sortText: s.sortText,
            filterText: open + s.label,
            range: s.kind === 'keyword' ? range : whole,
          })),
        }
      },
    })
  }

  return { register }
}
