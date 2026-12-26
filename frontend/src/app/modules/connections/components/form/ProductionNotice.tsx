import { TriangleAlert } from 'lucide-react'
import { txt } from '../../i18n'

export default function ProductionNotice() {
  return (
    <div role="alert" className="flex items-center gap-2 border-b border-border bg-error-soft px-4 py-2 text-[length:var(--fs-ui-sm)] text-error">
      <TriangleAlert size={14} className="shrink-0" />
      {txt.productionNotice.productionConnectionWithoutReadOnly}
    </div>
  )
}
