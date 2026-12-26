import { ChevronsDownUp, Filter, RefreshCw } from 'lucide-react'
import { IconButton } from '@/app/components/ui'
import { cn } from '@/app/utils/cn'
import { common } from '@/app/i18n'
import { txt } from '../i18n'

interface Props {
  disabled: boolean
  filterVisible: boolean
  onRefresh: () => void
  onCollapseAll: () => void
  onToggleFilter: () => void
}

export default function ExplorerActionButtons({ disabled, filterVisible, onRefresh, onCollapseAll, onToggleFilter }: Props) {
  return (
    <>
      <IconButton label={common.refresh} size="sm" disabled={disabled} onClick={onRefresh}><RefreshCw size={13} /></IconButton>
      <IconButton label={txt.explorerActionButtons.collapseAll} size="sm" disabled={disabled} onClick={onCollapseAll}><ChevronsDownUp size={14} /></IconButton>
      <IconButton label={txt.explorerActionButtons.filter} size="sm" disabled={disabled} aria-pressed={filterVisible} className={cn(filterVisible && 'bg-active text-text')} onClick={onToggleFilter}><Filter size={13} /></IconButton>
    </>
  )
}
