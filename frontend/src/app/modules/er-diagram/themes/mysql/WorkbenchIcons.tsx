import type { ErColumn } from '../../types/er.types'
import { common } from '@/app/i18n'
import { txt } from '../../i18n'

/** Icono de tabla de la cabecera: rejilla blanca con la franja superior azul. */
export function WorkbenchTableIcon() {
  return (
    <svg width="14" height="12" viewBox="0 0 14 12" aria-hidden className="shrink-0">
      <rect x="0.5" y="0.5" width="13" height="11" rx="1" fill="var(--wb-paper)" stroke="var(--wb-link)" />
      <rect x="1" y="1" width="12" height="3" fill="var(--wb-icon-header)" />
      <path d="M1 7 H13 M5 4 V11.5 M9 4 V11.5" stroke="var(--wb-icon-grid)" strokeWidth="0.8" />
    </svg>
  )
}

/** Llave amarilla de la PK. */
function KeyIcon() {
  return (
    <svg width="11" height="11" viewBox="0 0 11 11" aria-label={common.primaryKey}>
      <g transform="rotate(-50 5.5 5.5)">
        <circle cx="2.8" cy="5.5" r="2.3" fill="var(--wb-key)" stroke="var(--wb-key-stroke)" strokeWidth="0.8" />
        <path d="M5 4.7 H10.4 V6.3 H9.6 V7.6 H8.6 V6.3 H7.8 V7.2 H6.8 V6.3 H5 Z" fill="var(--wb-key)" stroke="var(--wb-key-stroke)" strokeWidth="0.6" />
      </g>
    </svg>
  )
}

/** Rombo de columna: turquesa = NOT NULL, blanco = admite NULL, rojo = clave foránea. */
function Diamond({ fill, stroke, label }: { fill: string; stroke: string; label: string }) {
  return (
    <svg width="10" height="10" viewBox="0 0 10 10" aria-label={label}>
      <path d="M5 0.8 L9.2 5 L5 9.2 L0.8 5 Z" fill={fill} stroke={stroke} strokeWidth="0.9" />
    </svg>
  )
}

export function WorkbenchColumnIcon({ column }: { column: ErColumn }) {
  if (column.isPrimaryKey) return <KeyIcon />
  if (column.isForeignKey) return <Diamond fill="var(--wb-fk)" stroke="var(--wb-fk-stroke)" label={common.foreignKey} />
  return column.nullable
    ? <Diamond fill="var(--wb-paper)" stroke="var(--wb-null-stroke)" label={txt.workbenchIcons.allowsNull} />
    : <Diamond fill="var(--wb-notnull)" stroke="var(--wb-notnull-stroke)" label="NOT NULL" />
}

/** Triángulos de la cabecera (▼) y de la barra Indexes (▶). */
export function Caret({ dir }: { dir: 'down' | 'right' }) {
  return (
    <svg width="9" height="9" viewBox="0 0 9 9" aria-hidden className="shrink-0">
      <path d={dir === 'down' ? 'M1 2.5 H8 L4.5 7 Z' : 'M2.5 1 V8 L7 4.5 Z'} fill={dir === 'down' ? 'var(--wb-arrow-open)' : 'var(--wb-arrow)'} />
    </svg>
  )
}
