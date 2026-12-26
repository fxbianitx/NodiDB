import type { HTMLAttributes } from 'react'
import { cn } from '@/app/utils/cn'
import type { Size } from './styles'

export type BadgeTone = 'neutral' | 'accent' | 'success' | 'warning' | 'error' | 'info'

const tones: Record<BadgeTone, string> = {
  neutral: 'border-border text-muted',
  accent: 'border-transparent bg-accent-soft text-accent-text',
  success: 'border-success/40 text-success',
  warning: 'border-warning/40 text-warning',
  error: 'border-error/40 text-error',
  info: 'border-info/40 text-info',
}

interface BadgeProps extends HTMLAttributes<HTMLSpanElement> {
  tone?: BadgeTone
  size?: Size
}

export default function Badge({ tone = 'neutral', size = 'md', className, ...props }: BadgeProps) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded border px-1.5 font-medium',
        size === 'sm' ? 'h-4 text-[10px]' : 'h-5 text-[11px]',
        tones[tone],
        className,
      )}
      {...props}
    />
  )
}
