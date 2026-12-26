import * as RS from '@radix-ui/react-switch'
import { cn } from '@/app/utils/cn'
import { disabledStyles, focusRing, type Size } from './styles'

interface SwitchProps extends RS.SwitchProps {
  size?: Size
  label?: string
}

export default function Switch({ size = 'md', label, className, ...props }: SwitchProps) {
  const track = size === 'sm' ? 'h-3.5 w-6' : 'h-4 w-7'
  const thumb = size === 'sm' ? 'h-2.5 w-2.5 data-[state=checked]:translate-x-2.5' : 'h-3 w-3 data-[state=checked]:translate-x-3'
  const control = (
    <RS.Root
      className={cn(
        'inline-flex shrink-0 items-center rounded-full border border-border bg-active px-px cursor-pointer',
        'transition-colors data-[state=checked]:border-accent data-[state=checked]:bg-accent',
        track,
        focusRing,
        disabledStyles,
        className,
      )}
      {...props}
    >
      <RS.Thumb className={cn('block rounded-full bg-text transition-transform data-[state=checked]:bg-accent-fg', thumb)} />
    </RS.Root>
  )
  if (!label) return control
  return (
    <label className="inline-flex items-center gap-2 text-[length:var(--fs-ui)] text-text">
      {control}
      {label}
    </label>
  )
}
