import type { LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import { cn } from '@/app/utils/cn'

interface EmptyStateProps {
  icon?: LucideIcon
  title: string
  description?: string
  action?: ReactNode
  className?: string
}

export default function EmptyState({ icon: Icon, title, description, action, className }: EmptyStateProps) {
  return (
    <div className={cn('flex h-full flex-col items-center justify-center gap-1.5 p-6 text-center', className)}>
      {Icon && <Icon size={24} strokeWidth={1.5} className="mb-1 text-faint" />}
      <p className="text-[length:var(--fs-ui)] font-medium text-text">{title}</p>
      {description && <p className="max-w-60 text-[length:var(--fs-ui-sm)] text-muted">{description}</p>}
      {action && <div className="mt-2">{action}</div>}
    </div>
  )
}
