import { useExplorerToolbar } from '../hooks/useExplorerToolbar'
import ExplorerActionButtons from './ExplorerActionButtons'

/** Botones de la cabecera del panel Explorador (los inserta el workspace en el SidePanel). */
export default function ExplorerSidebarActions() {
  const t = useExplorerToolbar()
  return (
    <ExplorerActionButtons disabled={t.disabled} filterVisible={t.filterVisible} onRefresh={t.refreshAll} onCollapseAll={t.collapseAll} onToggleFilter={t.toggleFilter} />
  )
}
