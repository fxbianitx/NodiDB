import type { ReactNode } from 'react'
import { TitleBar } from '@/app/components/shared'
import { useConnections } from '../../hooks/useConnections'
import { forceHome, useConnectionHomeStore } from '../../state/connectionHomeStore'
import { changeEngine } from '../../utils/draft'
import ConnectionDialogs from '../ConnectionDialogs'
import ConnectionEditor from '../editor/ConnectionEditor'
import EngineGallery from './EngineGallery'
import HomeSidebar from './HomeSidebar'
import HomeWelcome from './HomeWelcome'

interface Props {
  /** Botones de la barra superior (tema, etc.); los pone la app. */
  titleActions?: ReactNode
}

/**
 * Pantalla de conexiones: lo primero que se ve al abrir una ventana. Mientras no haya
 * conexión no se puede hacer nada más; al conectar, la app muestra el espacio de trabajo.
 */
export default function ConnectionsHome({ titleActions }: Props) {
  const view = useConnectionHomeStore((s) => s.view)
  const c = useConnections()

  let main: ReactNode
  if (view.kind === 'gallery') {
    main = <EngineGallery onPick={(engine) => forceHome({ kind: 'new', engine, folder: view.folder, carried: view.changing && changeEngine(view.changing, engine) })} />
  } else if (view.kind === 'new') {
    const seed = view.seedId ? c.connections.find((x) => x.id === view.seedId) : null
    main = <ConnectionEditor key={`new-${view.engine}`} engine={view.engine} folder={view.folder} seed={seed} carried={view.carried} />
  } else if (view.kind === 'edit') {
    const conn = c.connections.find((x) => x.id === view.id)
    main = conn ? <ConnectionEditor key={`edit-${conn.id}`} initial={conn} /> : <HomeWelcome />
  } else {
    main = <HomeWelcome />
  }

  return (
    <div className="flex h-screen flex-col bg-bg text-text">
      <TitleBar actions={titleActions} />
      <div className="flex min-h-0 flex-1">
        <HomeSidebar />
        <main className="min-w-0 flex-1">{main}</main>
      </div>
      <ConnectionDialogs />
    </div>
  )
}
