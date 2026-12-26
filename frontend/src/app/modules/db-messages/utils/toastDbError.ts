import { toast } from 'sonner'
import type { DbMessage } from '@/app/api'
import { explain } from './explain'
import { toDbMessage } from './toDbMessage'

/** Aviso flotante estándar para un error: título explicado y, debajo, qué hacer o el texto del motor. */
export function toastDbError(e: unknown, context?: string): DbMessage {
  const m = toDbMessage(e)
  const x = explain(m)
  const show = m.severity === 'error' ? toast.error : m.severity === 'warning' ? toast.warning : toast.info
  show(context ? `${context}: ${x.title}` : x.title, { description: x.suggestion ?? m.message })
  return m
}
