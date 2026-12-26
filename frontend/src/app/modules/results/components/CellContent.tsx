import { Braces, LockKeyhole } from 'lucide-react'
import { cn } from '@/app/utils/cn'
import type { FormattedCell } from '../types/results.types'
import { splitMatch } from '../utils/highlight'
import { common } from '@/app/i18n'

/**
 * Color por tipo de dato para leer la rejilla de un vistazo. Los colores son variables del tema
 * (--cell-*, en src/styles/themes/), así se podrán personalizar sin tocar este componente.
 */
const KIND_COLOR: Record<FormattedCell['kind'], string> = {
  text: 'text-cell-text',
  number: 'text-cell-number',
  date: 'text-cell-date',
  boolean: 'text-cell-bool',
  json: 'text-cell-json',
  binary: 'text-muted',
  null: 'italic text-faint',
  pending: 'italic text-faint',
}

interface Props {
  cell: FormattedCell
  highlight: string
  /** Columna de clave primaria: ámbar sea cual sea su tipo (salvo NULL). */
  primaryKey?: boolean
  /** Columna de contraseña: color propio y candado (salvo NULL). */
  secret?: boolean
  /** Si es false, solo NULL y la clave primaria llevan color propio. */
  typeColors?: boolean
}

export default function CellContent({ cell, highlight, primaryKey, secret, typeColors = true }: Props) {
  const empty = cell.kind === 'null' || cell.kind === 'pending'
  const isSecret = secret && !empty
  const [before, match, after] = splitMatch(cell.text, highlight)
  const text = match ? (
    <>
      {before}
      <mark className="bg-accent-soft text-accent-text">{match}</mark>
      {after}
    </>
  ) : (
    cell.text
  )
  return (
    <span
      className={cn(
        'flex min-w-0 items-center gap-1',
        cell.align === 'right' && 'justify-end',
        primaryKey && !empty ? 'font-medium text-cell-pk' : isSecret ? 'text-cell-secret' : typeColors || empty || cell.kind === 'binary' ? KIND_COLOR[cell.kind] : KIND_COLOR.text,
      )}
    >
      {isSecret && <LockKeyhole size={11} aria-label={common.password} className="shrink-0" />}
      {cell.kind === 'json' && <Braces size={11} className="shrink-0" />}
      <span className="truncate">{text}</span>
    </span>
  )
}
