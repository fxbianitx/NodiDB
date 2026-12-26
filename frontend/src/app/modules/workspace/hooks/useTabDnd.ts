import { useState, type DragEvent } from 'react'

/** Reordenado de pestañas con drag & drop nativo. */
export function useTabDnd(onReorder: (fromId: string, toId: string) => void) {
  const [dragId, setDragId] = useState<string | null>(null)
  const [overId, setOverId] = useState<string | null>(null)

  const reset = () => {
    setDragId(null)
    setOverId(null)
  }

  const bind = (tabId: string) => ({
    draggable: true,
    onDragStart: (e: DragEvent) => {
      e.dataTransfer.effectAllowed = 'move'
      e.dataTransfer.setData('text/plain', tabId)
      setDragId(tabId)
    },
    onDragOver: (e: DragEvent) => {
      if (!dragId) return
      e.preventDefault()
      setOverId(tabId)
    },
    onDrop: (e: DragEvent) => {
      e.preventDefault()
      if (dragId) onReorder(dragId, tabId)
      reset()
    },
    onDragEnd: reset,
  })

  return { dragId, overId, bind }
}
