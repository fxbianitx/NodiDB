import { Copy, Lightbulb } from 'lucide-react'
import type { ReactNode } from 'react'
import { toast } from 'sonner'
import type { DbMessage } from '@/app/api'
import { Badge, IconButton } from '@/app/components/ui'
import { common } from '@/app/i18n'
import { cn } from '@/app/utils/cn'
import { explain, SEVERITY_LABEL, showsOriginal } from '../utils/explain'
import { helpText } from '../utils/helpText'
import { SEVERITY_STYLE } from './severity'
import { txt } from '../i18n'

interface Props {
  message: DbMessage
  /** Línea y columna en el script (errores del editor). */
  location?: { line: number; column?: number }
  /** Botones bajo el mensaje (Ir al error, Reintentar…). */
  actions?: ReactNode
  className?: string
}

const Field = ({ label, children }: { label: string; children: ReactNode }) => (
  <div className="grid grid-cols-[88px_1fr] gap-2">
    <dt className="text-faint">{label}</dt>
    <dd className="min-w-0 whitespace-pre-wrap break-words font-mono text-muted">{children}</dd>
  </div>
)

/**
 * Mensaje de base de datos estándar: qué pasó, por qué, qué hacer, el texto original del motor y sus datos
 * (tabla, columna, restricción, detalle, pista…). Mismo aspecto para errores, advertencias y avisos.
 */
export default function DbMessageCard({ message: m, location, actions, className }: Props) {
  const e = explain(m)
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(helpText(m, location))
      toast.success(txt.dbMessageCard.messageCopied)
    } catch {
      toast.error(common.copyFailed)
    }
  }
  const style = SEVERITY_STYLE[m.severity]
  const Icon = style.icon
  const where = [m.schema && m.table && !m.table.includes('.') ? `${m.schema}.${m.table}` : m.table, m.column].filter(Boolean)
  return (
    <section role={m.severity === 'error' ? 'alert' : 'status'} className={cn('w-full max-w-2xl rounded-lg border bg-sidebar/60 p-4', style.border, className)}>
      <header className="flex items-start gap-3">
        <span className={cn('flex size-8 shrink-0 items-center justify-center rounded-full', style.soft, style.text)}>
          <Icon size={16} />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <h3 className="font-display text-[length:var(--fs-ui)] font-semibold text-text">{e.title}</h3>
            <Badge size="sm" className={cn(style.text, style.border)}>{SEVERITY_LABEL[m.severity]}</Badge>
            {m.code && <Badge size="sm" className="font-mono" title={txt.dbMessageCard.engineCode}>{m.code}</Badge>}
          </div>
          <p className="mt-1 text-[length:var(--fs-ui-sm)] leading-relaxed text-muted">{e.explanation}</p>
        </div>
        <IconButton size="sm" label={txt.dbMessageCard.copyMessage} onClick={() => void copy()}>
          <Copy size={13} />
        </IconButton>
      </header>

      <div className="mt-3 space-y-3 pl-11 text-[length:var(--fs-ui-sm)]">
        {e.suggestion && (
          <p className="flex gap-2 rounded-md bg-accent-soft/60 px-2.5 py-2 text-text">
            <Lightbulb size={14} className="mt-0.5 shrink-0 text-accent-text" />
            <span>{e.suggestion}</span>
          </p>
        )}
        {showsOriginal(m, e) && (
          <pre className="whitespace-pre-wrap break-words rounded-md border border-border bg-bg px-2.5 py-2 font-mono text-[12px] leading-5 text-text">{m.message}</pre>
        )}
        {(m.detail || m.hint || m.context || where.length > 0 || m.constraint || m.dataType || location) && (
          <dl className="space-y-1">
            {m.detail && <Field label={txt.dbMessageCard.detail}>{m.detail}</Field>}
            {m.hint && <Field label={txt.dbMessageCard.hint}>{m.hint}</Field>}
            {where.length > 0 && <Field label={m.column ? txt.dbMessageCard.column : txt.dbMessageCard.table}>{where.join('.')}</Field>}
            {m.constraint && <Field label={txt.dbMessageCard.constraint}>{m.constraint}</Field>}
            {m.dataType && <Field label={txt.dbMessageCard.type}>{m.dataType}</Field>}
            {location && <Field label={txt.dbMessageCard.position}>{txt.dbMessageCard.line} {location.line}{location.column ? txt.dbMessageCard.columnSuffix(location.column) : ''}</Field>}
            {m.context && <Field label={txt.dbMessageCard.context}>{m.context}</Field>}
          </dl>
        )}
        {actions && <div className="flex gap-2 pt-1">{actions}</div>}
      </div>
    </section>
  )
}
