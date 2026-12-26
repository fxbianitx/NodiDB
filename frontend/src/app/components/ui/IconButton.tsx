import { forwardRef, type ReactNode } from 'react'
import { cn } from '@/app/utils/cn'
import { buttonVariants, type ButtonProps } from './Button'
import { disabledStyles, focusRing } from './styles'
import Tooltip from './Tooltip'

export interface IconButtonProps extends Omit<ButtonProps, 'children'> {
  /** Obligatorio: nombre accesible del botón (y texto del tooltip). */
  label: string
  /** Atajo que se muestra en el tooltip ("mod+b"). */
  shortcut?: string
  /** Texto del tooltip si difiere del label; false lo desactiva. */
  tooltip?: ReactNode | false
  tooltipSide?: 'top' | 'right' | 'bottom' | 'left'
  children: ReactNode
}

const dims = { sm: 'h-6 w-6', md: 'h-7 w-7' }

/** Botón de solo icono: siempre con aria-label y tooltip (nombre + atajo). */
const IconButton = forwardRef<HTMLButtonElement, IconButtonProps>(function IconButton(
  { label, shortcut, tooltip, tooltipSide = 'bottom', variant = 'ghost', size = 'md', className, type = 'button', ...props },
  ref,
) {
  const button = (
    <button
      ref={ref}
      type={type}
      aria-label={label}
      className={cn(
        'inline-flex shrink-0 items-center justify-center rounded cursor-pointer transition-colors',
        dims[size],
        buttonVariants[variant],
        focusRing,
        disabledStyles,
        className,
      )}
      {...props}
    />
  )
  if (tooltip === false) return button
  return (
    <Tooltip content={tooltip ?? label} shortcut={shortcut} side={tooltipSide}>
      {button}
    </Tooltip>
  )
})

export default IconButton
