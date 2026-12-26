import { Code, Columns3, Copy, FileCode, Network, RefreshCw, Table2 } from 'lucide-react'
import type { MenuEntry } from '@/app/components/ui'
import type { ExplorerNode } from '../types/explorer.types'
import type { TableView } from '../types/tree.types'
import { common } from '@/app/i18n'
import { txt } from '../i18n'

export interface NodeMenuHandlers {
  onOpen: (node: ExplorerNode, view: TableView) => void
  onNewSelect: (node: ExplorerNode) => void
  onDiagram: (node: ExplorerNode) => void
  onCopy: (text: string, label: string) => void
  onRefresh: (node: ExplorerNode) => void
}

export function buildNodeMenu(node: ExplorerNode, h: NodeMenuHandlers): MenuEntry[] {
  const schema = node.meta.schema
  switch (node.type) {
    case 'table':
    case 'view':
      return [
        { id: 'data', label: common.openData, icon: <Table2 size={13} />, onSelect: () => h.onOpen(node, 'data') },
        { id: 'structure', label: txt.buildNodeMenu.viewStructure, icon: <Columns3 size={13} />, onSelect: () => h.onOpen(node, 'structure') },
        { id: 'ddl', label: txt.buildNodeMenu.viewDdl, icon: <Code size={13} />, onSelect: () => h.onOpen(node, 'ddl') },
        { id: 'select', label: common.newSelectQuery, icon: <FileCode size={13} />, onSelect: () => h.onNewSelect(node) },
        { id: 'diagram', label: txt.buildNodeMenu.viewErDiagram, icon: <Network size={13} />, onSelect: () => h.onDiagram(node) },
        { id: 's1', label: '', separator: true },
        { id: 'copy', label: common.copyName, icon: <Copy size={13} />, onSelect: () => h.onCopy(node.label, common.nameCopied) },
        { id: 'copyFull', label: txt.buildNodeMenu.copyFullName, icon: <Copy size={13} />, onSelect: () => h.onCopy(`${schema}.${node.label}`, txt.buildNodeMenu.fullNameCopied) },
        { id: 's2', label: '', separator: true },
        { id: 'refresh', label: common.refresh, icon: <RefreshCw size={13} />, onSelect: () => h.onRefresh(node) },
      ]
    case 'schema':
      return [
        { id: 'diagram', label: common.viewSchemaDiagram, icon: <Network size={13} />, onSelect: () => h.onDiagram(node) },
        { id: 's1', label: '', separator: true },
        { id: 'refresh', label: common.refresh, icon: <RefreshCw size={13} />, onSelect: () => h.onRefresh(node) },
      ]
    case 'column':
    case 'function':
      return [{ id: 'copy', label: common.copyName, icon: <Copy size={13} />, onSelect: () => h.onCopy(node.label, common.nameCopied) }]
    default:
      return [{ id: 'refresh', label: common.refresh, icon: <RefreshCw size={13} />, onSelect: () => h.onRefresh(node) }]
  }
}
