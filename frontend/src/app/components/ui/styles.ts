/** Anillo de foco de 1px con el color de acento (compartido por todos los controles). */
export const focusRing =
  'outline-none focus-visible:ring-1 focus-visible:ring-accent focus-visible:ring-offset-0'

export type Size = 'sm' | 'md'

export const controlHeight: Record<Size, string> = {
  sm: 'h-6 text-[length:var(--fs-ui-sm)]',
  md: 'h-7 text-[length:var(--fs-ui)]',
}

export const disabledStyles = 'disabled:opacity-50 disabled:pointer-events-none'

export const menuContent =
  'z-50 min-w-40 rounded-md border border-border bg-panel p-1 text-[length:var(--fs-ui)] text-text ' +
  'shadow-[var(--shadow-popover)]'

export const menuItem =
  'relative flex h-6 cursor-default select-none items-center gap-2 rounded px-2 text-[length:var(--fs-ui)] outline-none ' +
  'data-[highlighted]:bg-hover data-[disabled]:opacity-50 data-[disabled]:pointer-events-none'
