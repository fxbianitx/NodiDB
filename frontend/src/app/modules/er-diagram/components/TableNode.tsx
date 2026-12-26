import type { NodeProps } from '@xyflow/react'
import { Columns3, Crosshair, FileCode, Minus, Plus, Table2 } from 'lucide-react'
import { memo } from 'react'
import { ContextMenu, type MenuEntry } from '@/app/components/ui'
import type { TableNodeType } from '../hooks/useErLayout'
import { tableTone, useErHighlight } from '../state/erHighlightStore'
import { useErRenderAll } from '../state/erRenderAllStore'
import { useDiagramTheme } from '../themes/useDiagramTheme'
import { useErActions } from './ErActionsContext'
import { nodeHandles } from '../utils/handles'
import LiteTable from './LiteTable'
import { common, useLocale } from '@/app/i18n'
import { txt } from '../i18n'

function TableNode({ id, data, height }: NodeProps<TableNodeType>) {
  useLocale()
  const tone = useErHighlight((s) => tableTone(s, id))
  const selected = useErHighlight((s) => s.selectedTable === id)
  // Al exportar la imagen se dibujan todas completas, sea cual sea el zoom.
  const exporting = useErRenderAll((s) => s.all)
  const lite = useErHighlight((s) => s.lite) && !exporting
  const actions = useErActions()
  // La tabla la dibuja el estilo elegido; aquí solo se resuelven estado, menú y puntos de conexión.
  const { Table } = useDiagramTheme()
  const { table, columns, hiddenCount, canCollapse, linkedColumns, direction } = data
  const across = direction === 'RIGHT'
  // Los puntos de conexión no se miden en pantalla: van calculados en cada tabla (nodeHandles, en useErLayout),
  // así la versión simplificada no necesita dibujarlos y las líneas siguen en su sitio.
  // El envoltorio .er-node recibe el atenuado del resto al resaltar (vendors.css).
  const lit = tone !== 'normal' || undefined
  if (lite) {
    return (
      <div className="er-node h-full" data-lit={lit}>
        <LiteTable handles={nodeHandles(data, height ?? 0)} name={table.name} tone={tone} selected={selected} isView={table.kind !== 'table'} />
      </div>
    )
  }

  const menu: MenuEntry[] = [
    { id: 'data', label: common.openData, icon: <Table2 size={13} />, onSelect: () => actions.openTable(id, 'data') },
    { id: 'structure', label: txt.tableNode.viewStructure, icon: <Columns3 size={13} />, onSelect: () => actions.openTable(id, 'structure') },
    { id: 'select', label: common.newSelectQuery, icon: <FileCode size={13} />, onSelect: () => actions.newSelect(id) },
    { id: 's1', label: '', separator: true },
    { id: 'focus', label: txt.tableNode.centerOnItsRelationships, icon: <Crosshair size={13} />, onSelect: () => actions.focusOn(id) },
    ...(actions.addRelated && actions.removeTable
      ? [
          { id: 's2', label: '', separator: true },
          { id: 'related', label: txt.tableNode.addRelatedTables, icon: <Plus size={13} />, onSelect: () => actions.addRelated?.(id) },
          { id: 'remove', label: txt.tableNode.removeFromDiagram, icon: <Minus size={13} />, onSelect: () => actions.removeTable?.(id) },
        ]
      : []),
  ]

  return (
    <ContextMenu items={menu}>
      {/* Envoltura DOM: el menú contextual necesita un elemento que reciba el clic derecho (Table es un componente). */}
      <div className="er-node h-full" data-lit={lit}>
        <Table
          table={table}
          columns={columns}
          hiddenCount={hiddenCount}
          canCollapse={canCollapse}
          linkedColumns={linkedColumns}
          across={across}
          selected={selected}
          tone={tone}
          onToggle={() => actions.toggleExpanded(id)}
        />
      </div>
    </ContextMenu>
  )
}

export default memo(TableNode)
