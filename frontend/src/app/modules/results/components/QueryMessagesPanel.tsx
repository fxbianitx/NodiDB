import { useMemo } from 'react'
import { useQueryRunsStore, useQueryStatus } from '@/app/modules/query-editor'
import { buildLog } from '../utils/buildLog'
import MessagesLog from './MessagesLog'
import { useLocale } from '@/app/i18n'

/** Pestaña "Mensajes": registro de ejecuciones de la pestaña de consulta. */
export default function QueryMessagesPanel({ tabId }: { tabId: string }) {
  const status = useQueryStatus(tabId)
  const locale = useLocale()
  const lines = useMemo(() => buildLog(status?.history ?? []), [status?.history, locale]) // eslint-disable-line react-hooks/exhaustive-deps
  return <MessagesLog lines={lines} onClear={() => useQueryRunsStore.getState().clearHistory(tabId)} />
}
