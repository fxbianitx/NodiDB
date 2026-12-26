import { useEffect, useState } from 'react'
import { toast } from 'sonner'
import { toDbMessage } from '@/app/modules/db-messages'
import { txt } from '../i18n'
import { cancelRead, countTableRows } from '../services/tableViewerService'
import type { AppliedFilters } from './useTableFilters'
import type { RowTotal, TableViewerTarget } from '../types/table-viewer.types'
import { totalFromPage } from '../utils/rowTotal'

interface Options {
  target: TableViewerTarget
  applied: AppliedFilters
  /** Cambia al recargar: se vuelve a contar. */
  nonce: number
  /** La página que se ve, ya leída. */
  page: { offset: number; rows: number; pageSize: number } | null
}

/**
 * Total de filas para la paginación. Se cuenta cuando la página ya está y solo si hace falta. Depende de la tabla y los filtros:
 * al paginar, ordenar o cambiar el tamaño de página se reutiliza.
 */
export function useTableTotal({ target, applied, nonce, page }: Options) {
  const { connectionId, database, schema, table } = target
  const key = JSON.stringify([connectionId, database, schema, table, applied, nonce])
  const [counted, setCounted] = useState<{ key: string; total: RowTotal | null } | null>(null)
  const [allFor, setAllFor] = useState<string | null>(null)
  const all = allFor === key
  // Con la primera página leída ya se puede contar; pasar a otra no corta el recuento en marcha.
  const [seen, setSeen] = useState<string | null>(null)
  const ready = page !== null
  useEffect(() => {
    if (ready) setSeen(key)
  }, [ready, key])

  const known = counted?.key === key ? counted.total : null
  const fromPage = page && totalFromPage(page.offset, page.rows, page.pageSize)
  const needed = seen === key && !fromPage && (counted?.key !== key || (all && known?.kind !== 'exact'))

  useEffect(() => {
    if (!needed) return
    const runId = crypto.randomUUID()
    let pending = true
    const finish = (total: RowTotal | null) => {
      if (!pending) return
      pending = false
      setCounted({ key, total })
      setAllFor(null)
    }
    countTableRows({ runId, connectionId, database, schema, table, ...applied, all }).then(finish, (e: unknown) => {
      // Si no se puede contar, se sigue paginando con lo que se sabía.
      if (pending && all) toast.error(txt.pagination.couldntCountAll, { description: toDbMessage(e).message })
      finish(known)
    })
    return () => {
      if (pending) cancelRead(runId)
      pending = false
    }
  }, [needed, key, all]) // eslint-disable-line react-hooks/exhaustive-deps

  return { total: fromPage ?? known, counting: needed, countAll: () => setAllFor(key), stopCounting: all && needed ? () => setAllFor(null) : null }
}
