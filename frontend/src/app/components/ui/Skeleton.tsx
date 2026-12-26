import type { HTMLAttributes } from 'react'
import { cn } from '@/app/utils/cn'

export default function Skeleton({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return <div aria-hidden className={cn('animate-pulse rounded bg-active', className)} {...props} />
}
