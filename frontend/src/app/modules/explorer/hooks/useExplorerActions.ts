import { toast } from 'sonner'
import { previewSqlOf } from '@/app/modules/connections'
import type { ExplorerNode } from '../types/explorer.types'
import type { DiagramTarget, TableTarget, TableView } from '../types/tree.types'
import { buildNodeMenu } from '../utils/buildNodeMenu'
import type { ExplorerTreeApi } from './useExplorerTree'
import { common } from '@/app/i18n'

interface Options {
  connectionId: string
  tree: ExplorerTreeApi
  onOpenTable: (target: TableTarget, view: TableView) => void
  onNewQuery: (connectionId: string, sql: string) => void
  onOpenDiagram: (target: DiagramTarget) => void
}

/** Acciones sobre nodos: abrir, consulta SELECT, copiar y refrescar, más el menú contextual. */
export function useExplorerActions({ connectionId, tree, onOpenTable, onNewQuery, onOpenDiagram }: Options) {
  const target = (node: ExplorerNode): TableTarget => ({
    connectionId,
    database: node.meta.database ?? tree.database ?? '',
    schema: node.meta.schema ?? '',
    table: node.label,
    kind: node.meta.kind ?? 'table',
  })

  const open = (node: ExplorerNode, view: TableView = 'data') => {
    if (node.type === 'table' || node.type === 'view') onOpenTable(target(node), view)
  }

  /** Esquema: diagrama completo. Tabla o vista: diagrama enfocado en ella y sus vecinas. */
  const diagram = (node: ExplorerNode) => {
    const database = node.meta.database ?? tree.database ?? ''
    if (node.type === 'schema') onOpenDiagram({ connectionId, database, schema: node.label })
    else if (node.type === 'table' || node.type === 'view')
      onOpenDiagram({ connectionId, database, schema: node.meta.schema ?? '', focusTable: node.label })
  }

  const newSelect = (node: ExplorerNode) =>
    onNewQuery(connectionId, previewSqlOf(connectionId, node.meta.schema ?? '', node.label))

  const copy = async (text: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text)
      toast.success(label)
    } catch {
      toast.error(common.copyFailed)
    }
  }

  const refresh = (node: ExplorerNode) => tree.refresh(node.type === 'folder' && node.parentId ? node.parentId : node.id)

  const menuFor = (node: ExplorerNode) =>
    buildNodeMenu(node, { onOpen: open, onNewSelect: newSelect, onDiagram: diagram, onCopy: (t, l) => void copy(t, l), onRefresh: refresh })

  return { open, diagram, menuFor }
}
