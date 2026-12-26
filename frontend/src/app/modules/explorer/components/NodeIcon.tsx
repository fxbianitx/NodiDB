import { Columns3, Database, Eye, Folder, FolderOpen, Layers, SquareFunction, Table2, type LucideIcon } from 'lucide-react'
import type { NodeType } from '../types/explorer.types'

const ICONS: Record<NodeType, LucideIcon> = {
  database: Database, schema: Layers, folder: Folder, table: Table2, view: Eye, function: SquareFunction, column: Columns3,
}

export default function NodeIcon({ type, open }: { type: NodeType; open?: boolean }) {
  const Icon = type === 'folder' && open ? FolderOpen : ICONS[type]
  return <Icon size={14} strokeWidth={1.6} className="shrink-0 text-muted" />
}
