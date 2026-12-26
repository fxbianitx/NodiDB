import { forwardRef, type InputHTMLAttributes } from 'react'
import { cn } from '@/app/utils/cn'
import { controlHeight, disabledStyles, type Size } from './styles'

export interface InputProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'size'> {
  size?: Size
  /** Usa JetBrains Mono (hosts, SQL, valores). */
  mono?: boolean
  invalid?: boolean
}

const Input = forwardRef<HTMLInputElement, InputProps>(function Input(
  { size = 'md', mono, invalid, className, ...props },
  ref,
) {
  return (
    <input
      ref={ref}
      aria-invalid={invalid || undefined}
      className={cn(
        'w-full rounded border bg-bg px-2 text-text placeholder:text-faint transition-colors',
        'outline-none hover:bg-hover/40 focus-visible:border-accent focus-visible:ring-1 focus-visible:ring-accent',
        invalid ? 'border-error' : 'border-border',
        controlHeight[size],
        mono && 'font-mono',
        disabledStyles,
        className,
      )}
      {...props}
    />
  )
})

export default Input
