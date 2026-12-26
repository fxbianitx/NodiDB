import type { KeyboardEvent } from 'react'
import type { ExplorerNode } from '../types/explorer.types'
import type { TreeRow } from '../types/tree.types'

interface Options {
  rows: TreeRow[]
  selectedId: string | null
  select: (id: string) => void
  expand: (id: string) => void
  collapse: (id: string) => void
  toggle: (id: string) => void
  open: (node: ExplorerNode) => void
}

/** Navegación por teclado del árbol: ↑↓ mover, →← expandir/colapsar, Enter abrir. */
export function useTreeKeyboard({ rows, selectedId, select, expand, collapse, toggle, open }: Options) {
  const nodes = rows.filter((r): r is Extract<TreeRow, { kind: 'node' }> => r.kind === 'node')

  return (e: KeyboardEvent<HTMLElement>) => {
    const idx = nodes.findIndex((r) => r.node.id === selectedId)
    const cur = nodes[idx]
    const go = (i: number) => nodes[i] && select(nodes[i].node.id)
    let handled = true

    switch (e.key) {
      case 'ArrowDown': go(Math.min(nodes.length - 1, idx + 1)); break
      case 'ArrowUp': go(Math.max(0, idx - 1)); break
      case 'Home': go(0); break
      case 'End': go(nodes.length - 1); break
      case 'ArrowRight':
        if (!cur?.node.hasChildren) break
        if (!cur.expanded) expand(cur.node.id)
        else if (nodes[idx + 1]?.node.parentId === cur.node.id) go(idx + 1)
        break
      case 'ArrowLeft':
        if (cur?.expanded) collapse(cur.node.id)
        else if (cur?.node.parentId) select(cur.node.parentId)
        break
      case 'Enter':
        if (!cur) break
        if (cur.node.type === 'table' || cur.node.type === 'view') open(cur.node)
        else if (cur.node.hasChildren) toggle(cur.node.id)
        break
      default: handled = false
    }
    if (handled) e.preventDefault()
  }
}
