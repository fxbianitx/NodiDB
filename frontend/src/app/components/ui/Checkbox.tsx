import * as RC from '@radix-ui/react-checkbox'
import { Check } from 'lucide-react'
import { cn } from '@/app/utils/cn'
import { disabledStyles, focusRing, type Size } from './styles'

interface CheckboxProps extends Omit<RC.CheckboxProps, 'size'> {
  size?: Size
  label?: string
}

export default function Checkbox({ size = 'md', label, className, id, ...props }: CheckboxProps) {
  const box = size === 'sm' ? 'h-3.5 w-3.5' : 'h-4 w-4'
  const control = (
    <RC.Root
      id={id}
      className={cn(
        'flex shrink-0 items-center justify-center rounded-[3px] border border-border bg-bg cursor-pointer',
        'transition-colors hover:bg-hover data-[state=checked]:border-accent data-[state=checked]:bg-accent',
        box,
        focusRing,
        disabledStyles,
        className,
      )}
      {...props}
    >
      <RC.Indicator>
        <Check size={size === 'sm' ? 10 : 12} strokeWidth={3} className="text-accent-fg" />
      </RC.Indicator>
    </RC.Root>
  )
  if (!label) return control
  return (
    <label className="inline-flex items-center gap-2 text-[length:var(--fs-ui)] text-text">
      {control}
      {label}
    </label>
  )
}
