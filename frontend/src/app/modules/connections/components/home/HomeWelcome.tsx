import { AppWindow, Plus } from 'lucide-react'
import { ErrorState } from '@/app/components/shared'
import { Button, Skeleton } from '@/app/components/ui'
import { getAvailableEngines } from '../../engines/registry'
import { useConnections } from '../../hooks/useConnections'
import { showHome } from '../../state/connectionHomeStore'
import EngineBadge from '../EngineBadge'
import RecentCard from '../RecentCard'
import { common } from '@/app/i18n'
import { txt } from '../../i18n'

/** Portada: conexiones recientes y accesos para crear una nueva. */
export default function HomeWelcome() {
  const c = useConnections()
  return (
    <div className="h-full overflow-auto">
      <div className="mx-auto flex max-w-[680px] flex-col px-8 py-14">
        <h1 className="font-display text-[26px] font-semibold tracking-[-0.025em] text-text">{txt.homeWelcome.connectToADatabase}</h1>
        <p className="mt-1.5 text-[13px] text-muted">{txt.homeWelcome.pickASavedConnectionOr}</p>
        <div className="mt-5 flex gap-2">
          <Button variant="primary" onClick={() => c.create()}><Plus size={14} />{txt.homeWelcome.newConnection}</Button>
          <Button onClick={() => void c.openInNewWindow()}><AppWindow size={13} />{common.newWindow}</Button>
        </div>

        <h2 className="section-label mb-2 mt-10">{common.recent}</h2>
        {c.loadError ? (
          <ErrorState message={c.loadError} onRetry={c.retryLoad} className="h-auto rounded-md border border-border py-6" />
        ) : (
          <div className="grid grid-cols-3 gap-2">
            {c.loading
              ? Array.from({ length: 3 }, (_, i) => <Skeleton key={i} className="h-[84px]" />)
              : c.recent.map((conn) => (
                  <RecentCard key={conn.id} connection={conn} status={c.statusOf(conn.id)} onConnect={() => void c.connect(conn)} />
                ))}
            {!c.loading && c.recent.length === 0 && <p className="col-span-3 text-[12px] text-faint">{txt.homeWelcome.youHaventOpenedAnyConnections}</p>}
          </div>
        )}

        <h2 className="section-label mb-2 mt-10">{txt.homeWelcome.startWithAnEngine}</h2>
        <div className="flex flex-wrap gap-1.5">
          {getAvailableEngines().map((e) => (
            <button
              key={e.id}
              type="button"
              onClick={() => showHome({ kind: 'new', engine: e.id })}
              className="flex h-7 cursor-pointer items-center gap-1.5 rounded-full border border-border pl-1 pr-2.5 text-[12px] text-muted outline-none transition-colors hover:bg-hover hover:text-text focus-visible:ring-1 focus-visible:ring-accent"
            >
              <EngineBadge engine={e.id} />
              {e.name}
            </button>
          ))}
        </div>
      </div>
    </div>
  )
}
