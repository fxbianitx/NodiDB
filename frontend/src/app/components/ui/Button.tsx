import { forwardRef, type ButtonHTMLAttributes } from 'react'
import { cn } from '@/app/utils/cn'
import { controlHeight, disabledStyles, focusRing, type Size } from './styles'

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger'

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant
  size?: Size
}

export const buttonVariants: Record<ButtonVariant, string> = {
  primary: 'bg-accent text-accent-fg hover:bg-accent-hover',
  secondary: 'border border-border bg-panel text-text hover:bg-hover',
  ghost: 'text-muted hover:bg-hover hover:text-text',
  danger: 'border border-error text-error hover:bg-error-soft',
}

const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = 'secondary', size = 'md', className, type = 'button', ...props },
  ref,
) {
  return (
    <button
      ref={ref}
      type={type}
      className={cn(
        'inline-flex shrink-0 items-center justify-center gap-1.5 rounded px-2.5 font-medium',
        'cursor-pointer transition-colors',
        controlHeight[size],
        buttonVariants[variant],
        focusRing,
        disabledStyles,
        className,
      )}
      {...props}
    />
  )
})

export default Button
