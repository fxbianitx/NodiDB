import type { DbMessage } from '@/app/api'
import { toDbMessage } from '@/app/modules/db-messages'
import { useCallback, useEffect, useState } from 'react'
import { getErLayout, getSavedDiagram, getSchemaRelations } from '../services/erDiagramService'
import type { ErPositions, ErTarget, SavedDiagram, SchemaGraph } from '../types/er.types'

type State =
  | { status: 'loading' }
  | { status: 'error'; error: DbMessage }
  | { status: 'ready'; graph: SchemaGraph; saved: ErPositions | null; diagram: SavedDiagram | null }

/** Carga el grafo del esquema y las posiciones guardadas (del esquema o del diagrama guardado). */
export function useSchemaGraph(target: ErTarget) {
  const [state, setState] = useState<State>({ status: 'loading' })
  const [nonce, setNonce] = useState(0)
  const { connectionId, database, schema, diagramId } = target

  useEffect(() => {
    let cancelled = false
    setState({ status: 'loading' })
    const ref = { connectionId, database, schema }
    Promise.all([getSchemaRelations(ref), diagramId ? getSavedDiagram(diagramId) : getErLayout(ref)])
      .then(([graph, saved]) => {
        if (cancelled) return
        const diagram = diagramId ? (saved as SavedDiagram) : null
        setState({ status: 'ready', graph, diagram, saved: diagram ? diagram.positions : (saved as ErPositions | null) })
      })
      .catch((e: unknown) => !cancelled && setState({ status: 'error', error: toDbMessage(e) }))
    return () => {
      cancelled = true
    }
  }, [connectionId, database, schema, diagramId, nonce])

  const reload = useCallback(() => setNonce((n) => n + 1), [])
  return { state, reload }
}
