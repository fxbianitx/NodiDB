import { CircleX, Info, MessageSquareText, TriangleAlert, type LucideIcon } from 'lucide-react'
import type { DbSeverity } from '@/app/api'

/** Icono y color de cada gravedad: igual en toda la app. */
export const SEVERITY_STYLE: Record<DbSeverity, { icon: LucideIcon; text: string; soft: string; border: string }> = {
  error: { icon: CircleX, text: 'text-error', soft: 'bg-error/10', border: 'border-error/30' },
  warning: { icon: TriangleAlert, text: 'text-warning', soft: 'bg-warning/10', border: 'border-warning/30' },
  notice: { icon: MessageSquareText, text: 'text-info', soft: 'bg-info/10', border: 'border-info/30' },
  info: { icon: Info, text: 'text-muted', soft: 'bg-active', border: 'border-border' },
}
