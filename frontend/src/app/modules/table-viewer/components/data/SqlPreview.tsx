import { Copy } from 'lucide-react'
import { IconButton } from '@/app/components/ui'
import { common } from '@/app/i18n'

/** SQL que se ejecuta para la vista actual (se abre desde la barra de filtros). */
export default function SqlPreview({ sql, onCopy }: { sql: string; onCopy: () => void }) {
  return (
    <div className="flex shrink-0 items-start gap-1 border-b border-border bg-sidebar py-1 pl-3 pr-1">
      <pre className="min-w-0 flex-1 overflow-x-auto py-0.5 font-mono text-[length:var(--fs-ui-sm)] text-text">{sql}</pre>
      <IconButton label={common.copySql} size="sm" onClick={onCopy}><Copy size={12} /></IconButton>
    </div>
  )
}
