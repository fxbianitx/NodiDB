import { Fingerprint, KeyRound, ListTree, type LucideIcon } from 'lucide-react'
import { Badge, type BadgeTone } from '@/app/components/ui'
import type { IndexInfo } from '@/app/modules/explorer'
import { Head, none, row, td, th } from './structureTable'
import { common } from '@/app/i18n'
import { txt } from '../../i18n'

interface Kind {
  icon: LucideIcon
  label: string
  tone: BadgeTone
}

const kindOf = (i: IndexInfo): Kind =>
  i.isPrimary
    ? { icon: KeyRound, label: common.primaryKey, tone: 'warning' }
    : i.isUnique
      ? { icon: Fingerprint, label: txt.indexesTable.unique, tone: 'success' }
      : { icon: ListTree, label: txt.indexesTable.index, tone: 'neutral' }

/** Primero la clave primaria, luego los únicos y después el resto, por nombre. */
export const sortIndexes = (indexes: IndexInfo[]) =>
  [...indexes].sort((a, b) => Number(b.isPrimary) - Number(a.isPrimary) || Number(b.isUnique) - Number(a.isUnique) || a.name.localeCompare(b.name))

/** Índices con el mismo aspecto que la tabla de columnas: una fila por índice, columnas en orden. */
export default function IndexesTable({ indexes }: { indexes: IndexInfo[] }) {
  return (
    <table className="w-full border-collapse text-[length:var(--fs-ui-sm)]">
      <Head>
        <th className={`${th} w-10`}>#</th><th className={th}>{txt.indexesTable.name}</th><th className={th}>{common.columns}</th><th className={th}>{txt.indexesTable.type}</th><th className={th}>{txt.indexesTable.method}</th>
      </Head>
      <tbody>
        {indexes.length === 0 && (
          <tr className="border-b border-border">
            <td colSpan={5} className={`${td} text-muted`}>{txt.indexesTable.thisTableHasNoIndexes}</td>
          </tr>
        )}
        {sortIndexes(indexes).map((index, i) => {
          const kind = kindOf(index)
          const Icon = kind.icon
          return (
            <tr key={index.name} className={row}>
              <td className={`${td} font-mono text-faint tabular-nums`}>{i + 1}</td>
              <td className={`${td} font-mono font-medium`}>{index.name}</td>
              <td className={td}>
                <span className="flex flex-wrap items-center gap-1 py-1">
                  {index.columns.map((c, n) => (
                    <span key={`${c}-${n}`} className="inline-flex h-5 items-center gap-1 rounded bg-active px-1.5 font-mono text-[11px] text-text">
                      {index.columns.length > 1 && <span className="text-faint tabular-nums">{n + 1}</span>}
                      {c}
                    </span>
                  ))}
                </span>
              </td>
              <td className={td}>
                <Badge tone={kind.tone} size="sm"><Icon size={10} />{kind.label}</Badge>
              </td>
              <td className={`${td} font-mono text-muted`}>{index.method || none}</td>
            </tr>
          )
        })}
      </tbody>
    </table>
  )
}
