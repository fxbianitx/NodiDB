import type { ReactNode } from 'react'
import { FileCode, Network, RefreshCw } from 'lucide-react'
import { Button, IconButton } from '@/app/components/ui'
import { common } from '@/app/i18n'
import { txt } from '../i18n'

interface Props {
  onRefresh: () => void
  onOpenQuery: () => void
  onOpenDiagram?: () => void
  /** Menú «Exportar» (solo en la vista de datos). */
  exportMenu?: ReactNode
}

/** En ventanas estrechas (o con zoom) quedan solo los iconos: con el texto, el último botón se salía. */
const label = 'hidden lg:inline'

/** Acciones de la tabla, a la derecha de las sub-pestañas. */
export default function TableActions({ onRefresh, onOpenQuery, onOpenDiagram, exportMenu }: Props) {
  return (
    <div className="flex shrink-0 items-center gap-1">
      <IconButton label={common.refresh} size="sm" onClick={onRefresh}><RefreshCw size={13} /></IconButton>
      {exportMenu}
      {onOpenDiagram && <Button size="sm" variant="ghost" className="whitespace-nowrap" aria-label={txt.tableActions.viewInDiagram} title={txt.tableActions.viewInDiagram} onClick={onOpenDiagram}><Network size={12} /><span className={label}>{txt.tableActions.viewInDiagram}</span></Button>}
      <Button size="sm" variant="ghost" className="whitespace-nowrap" aria-label={txt.tableActions.openInQuery} title={txt.tableActions.openInQuery} onClick={onOpenQuery}><FileCode size={12} /><span className={label}>{txt.tableActions.openInQuery}</span></Button>
    </div>
  )
}
