import { TriangleAlert } from 'lucide-react'
import { BASE_PADDING_PX, INDENT_PX } from '../constants/explorer.constants'
import { common } from '@/app/i18n'
import { txt } from '../i18n'

interface Props {
  depth: number
  message: string
  onRetry: () => void
  rowHeight: number
}

export default function ErrorRow({ depth, message, onRetry, rowHeight }: Props) {
  return (
    <div
      role="treeitem"
      aria-selected={false}
      title={message}
      style={{ paddingLeft: BASE_PADDING_PX + depth * INDENT_PX + 20, height: rowHeight }}
      className="flex items-center gap-1.5 pr-2 text-[length:var(--fs-ui-sm)] text-error"
    >
      <TriangleAlert size={12} className="shrink-0" />
      <span className="truncate">{txt.errorRow.couldntLoad}</span>
      <button type="button" onClick={onRetry} className="cursor-pointer font-medium underline outline-none hover:text-accent-hover focus-visible:ring-1 focus-visible:ring-accent">
        {common.retry}
      </button>
    </div>
  )
}
