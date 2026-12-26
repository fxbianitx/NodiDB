import { useState } from 'react'
import { useQueryRunsStore } from '../state/queryRunsStore'
import { goToEditorPosition } from '../state/editorNavStore'
import { cancelRun, loadMoreRows } from './runActions'
import { useElapsed } from './useElapsed'

/** Controles de la ejecución de una pestaña para el panel de resultados. */
export function useRunControls(tabId: string) {
  const run = useQueryRunsStore((s) => s.runs[tabId])
  const [loadingMore, setLoadingMore] = useState(false)
  const elapsedMs = useElapsed(run)

  return {
    elapsedMs,
    loadingMore,
    cancel: () => void cancelRun(tabId),
    loadMore: async (resultIndex: number) => {
      setLoadingMore(true)
      await loadMoreRows(tabId, resultIndex)
      setLoadingMore(false)
    },
    goToError: () => {
      const e = run?.error
      if (e?.line) goToEditorPosition(tabId, e.line, e.position ?? 1)
    },
  }
}
