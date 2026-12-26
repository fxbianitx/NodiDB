import { ChevronRight } from 'lucide-react'
import { useState } from 'react'
import { cn } from '@/app/utils/cn'

function Primitive({ value }: { value: unknown }) {
  if (value === null) return <span className="italic text-faint">null</span>
  if (typeof value === 'string') return <span className="text-success">"{value}"</span>
  if (typeof value === 'number') return <span className="text-warning">{value}</span>
  return <span className="text-info">{String(value)}</span>
}

export default function JsonTree({ name, value, depth = 0 }: { name?: string; value: unknown; depth?: number }) {
  const [open, setOpen] = useState(depth < 2)
  const isObj = value !== null && typeof value === 'object'
  const label = name !== undefined && <span className="text-accent-text">"{name}"<span className="text-muted">: </span></span>

  if (!isObj) return <div className="pl-4">{label}<Primitive value={value} /></div>

  const entries = Array.isArray(value) ? value.map((v, i) => [String(i), v] as const) : Object.entries(value as object)
  const [openB, closeB] = Array.isArray(value) ? ['[', ']'] : ['{', '}']
  return (
    <div className={cn(depth > 0 && 'pl-4')}>
      <button type="button" onClick={() => setOpen((o) => !o)} className="flex cursor-pointer items-center gap-0.5 outline-none hover:text-text">
        <ChevronRight size={11} className={cn('text-muted transition-transform', open && 'rotate-90')} />
        {label}
        <span className="text-muted">{openB}{!open && ` … ${entries.length} ${closeB}`}</span>
      </button>
      {open && (
        <>
          {entries.map(([k, v]) => <JsonTree key={k} name={Array.isArray(value) ? undefined : k} value={v} depth={depth + 1} />)}
          <div className="pl-4 text-muted">{closeB}</div>
        </>
      )}
    </div>
  )
}
