import { useActiveConnection } from '@/app/context/connection/useActiveConnection'
import { useExplorerStore } from '../state/explorerStore'
import { collapseAllNodes, refreshAll } from './loadTree'

/** Acciones de la cabecera del explorador (refrescar, colapsar todo, filtrar). */
export function useExplorerToolbar() {
  const { active } = useActiveConnection()
  const toggleFilter = useExplorerStore((s) => s.toggleFilter)
  const filterVisible = useExplorerStore((s) => s.filterVisible)
  return {
    disabled: !active,
    filterVisible,
    refreshAll: () => active && void refreshAll(active.id, active.engine, active.database),
    collapseAll: () => active && collapseAllNodes(active.id),
    toggleFilter,
  }
}
