import { Search, X } from 'lucide-react'
import { forwardRef, type InputHTMLAttributes, type KeyboardEvent } from 'react'
import { cn } from '@/app/utils/cn'
import { disabledStyles } from './styles'
import { common } from '@/app/i18n'

export interface SearchInputProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'size' | 'value' | 'onChange'> {
  value: string
  onValueChange: (v: string) => void
  /** Clases del contenedor (ancho, márgenes). */
  className?: string
}

/**
 * Buscador: campo relleno con lupa integrada, botón para limpiar y Esc para borrar.
 * Sin borde en reposo; al enfocar toma el fondo del editor y un halo suave del acento.
 */
const SearchInput = forwardRef<HTMLInputElement, SearchInputProps>(function SearchInput(
  { value, onValueChange, className, onKeyDown, ...props },
  ref,
) {
  const onKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Escape' && value) {
      e.stopPropagation()
      onValueChange('')
    }
    onKeyDown?.(e)
  }
  return (
    <div className={cn('group relative', className)}>
      <Search
        size={13}
        strokeWidth={2}
        className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-faint transition-colors group-focus-within:text-accent-text"
      />
      <input
        ref={ref}
        type="text"
        spellCheck={false}
        autoComplete="off"
        value={value}
        onChange={(e) => onValueChange(e.target.value)}
        onKeyDown={onKey}
        className={cn(
          'h-7 w-full rounded-md border border-transparent bg-hover/60 pl-8 pr-7 text-[length:var(--fs-ui-sm)] text-text',
          'placeholder:text-faint outline-none transition-[background-color,border-color,box-shadow] duration-150',
          'hover:bg-hover focus:border-accent/50 focus:bg-bg focus:shadow-[0_0_0_3px_color-mix(in_srgb,var(--accent)_18%,transparent)]',
          disabledStyles,
        )}
        {...props}
      />
      {value && (
        <button
          type="button"
          aria-label={common.clearSearch}
          onClick={() => onValueChange('')}
          className="absolute right-1.5 top-1/2 flex size-4 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full bg-faint/30 text-muted outline-none hover:bg-faint/50 hover:text-text focus-visible:ring-1 focus-visible:ring-accent"
        >
          <X size={10} strokeWidth={2.5} />
        </button>
      )}
    </div>
  )
})

export default SearchInput
