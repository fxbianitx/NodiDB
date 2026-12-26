import { ChevronRight } from 'lucide-react'
import { useState } from 'react'
import type { DbMessage } from '@/app/api'
import { cn } from '@/app/utils/cn'
import { explain } from '../utils/explain'
import DbMessageCard from './DbMessageCard'
import { SEVERITY_STYLE } from './severity'

interface Props {
  message: DbMessage
  location?: { line: number; column?: number }
}

/** Fila compacta (registro de Mensajes): icono, título y texto del motor; al pulsar se despliega la ficha. */
export default function DbMessageItem({ message: m, location }: Props) {
  const [open, setOpen] = useState(false)
  const style = SEVERITY_STYLE[m.severity]
  const Icon = style.icon
  const e = explain(m)
  return (
    <div className="min-w-0">
      <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} className="flex w-full min-w-0 cursor-pointer items-center gap-1.5 text-left hover:text-text">
        <ChevronRight size={12} className={cn('shrink-0 text-faint transition-transform', open && 'rotate-90')} />
        <Icon size={13} className={cn('shrink-0', style.text)} />
        <span className={cn('shrink-0 font-sans font-medium', style.text)}>{e.title}</span>
        <span className="min-w-0 truncate text-muted">{m.message}</span>
      </button>
      {open && <DbMessageCard message={m} location={location} className="my-2 max-w-none font-sans" />}
    </div>
  )
}
