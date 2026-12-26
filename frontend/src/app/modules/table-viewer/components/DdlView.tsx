import type { ThemeId } from '@/app/context/theme/themes.registry'
import { Copy, FileCode, FileText } from 'lucide-react'
import { EmptyState } from '@/app/components/shared'
import { Button } from '@/app/components/ui'
import type { ResourceState } from '../types/table-viewer.types'
import { ErrorBlock, LoadingBlock } from './AsyncState'
import { lazy, Suspense } from 'react'
import { common } from '@/app/i18n'
import { txt } from '../i18n'

// Monaco solo se carga al abrir la pestaña DDL.
const DdlEditor = lazy(() => import('./DdlEditor'))

interface Props {
  ddl: ResourceState<string> & { reload: () => void }
  /** Tema de color de la app; Monaco tiene uno con el mismo id. */
  theme: ThemeId
  onCopy: () => void
  onOpenQuery: () => void
}

export default function DdlView({ ddl, theme, onCopy, onOpenQuery }: Props) {
  if (ddl.status === 'error') return <ErrorBlock error={ddl.error} onRetry={ddl.reload} />
  if (ddl.data === null) return <LoadingBlock rows={10} />
  if (!ddl.data.trim()) return <EmptyState icon={FileText} title={txt.ddlView.noDdlAvailable} />
  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex h-8 shrink-0 items-center justify-end gap-1.5 border-b border-border px-2">
        <Button size="sm" variant="ghost" onClick={onCopy}><Copy size={12} />{common.copy}</Button>
        <Button size="sm" variant="ghost" onClick={onOpenQuery}><FileCode size={12} />{txt.ddlView.openInQuery}</Button>
      </div>
      <div className="min-h-0 flex-1">
        <Suspense fallback={<LoadingBlock rows={10} />}>
          <DdlEditor value={ddl.data} theme={theme} />
        </Suspense>
      </div>
    </div>
  )
}
