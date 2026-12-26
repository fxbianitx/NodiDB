import { useActiveConnection } from '@/app/context/connection/useActiveConnection'
import ExplorerContent, { type ExplorerHandlers } from './ExplorerContent'

/** Vista Explorador de la barra lateral. Abrir tablas y consultas lo resuelve el workspace (props). */
export default function ExplorerSidebar(props: ExplorerHandlers) {
  const { active } = useActiveConnection()
  // El espacio de trabajo solo se muestra con una conexión activa.
  if (!active) return null
  return <ExplorerContent key={active.id} connection={active} {...props} />
}
