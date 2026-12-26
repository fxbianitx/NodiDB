import { Check } from 'lucide-react'
import { Badge } from '@/app/components/ui'
import type { ColumnInfo } from '@/app/modules/explorer'
import { Head, none, row, td, th } from './structureTable'
import { txt } from '../../i18n'

interface Props {
  columns: ColumnInfo[]
  /** Columnas que forman parte de algún índice (no primario): se marcan en la columna «Clave». */
  indexed: ReadonlySet<string>
  onOpenTable: (schema: string, table: string) => void
}

export default function ColumnsTable({ columns, indexed, onOpenTable }: Props) {
  return (
    <table className="w-full border-collapse text-[length:var(--fs-ui-sm)]">
      <Head>
        <th className={`${th} w-10`}>#</th><th className={th}>{txt.columnsTable.name}</th><th className={th}>{txt.columnsTable.type}</th><th className={th}>{txt.columnsTable.null}</th>
        <th className={th}>{txt.columnsTable.default}</th><th className={th}>{txt.columnsTable.key}</th><th className={th}>{txt.columnsTable.comment}</th>
      </Head>
      <tbody>
        {columns.map((c, i) => (
          <tr key={c.name} className={row}>
            <td className={`${td} font-mono text-faint tabular-nums`}>{i + 1}</td>
            <td className={`${td} font-mono font-medium`}>{c.name}</td>
            <td className={`${td} font-mono text-muted`}>{c.dataType}</td>
            <td className={td}>{c.nullable ? <Check size={13} className="text-success" /> : none}</td>
            <td className={`${td} font-mono text-muted`}>{c.defaultValue ?? none}</td>
            <td className={td}>
              <span className="flex items-center gap-1">
                {c.isPrimaryKey && <Badge tone="warning" size="sm">PK</Badge>}
                {c.foreignKey && (
                  <button type="button" title={`→ ${c.foreignKey.table}.${c.foreignKey.column}`} onClick={() => onOpenTable(c.foreignKey!.schema, c.foreignKey!.table)} className="cursor-pointer">
                    <Badge tone="info" size="sm" className="hover:bg-hover">FK → {c.foreignKey.table}.{c.foreignKey.column}</Badge>
                  </button>
                )}
                {indexed.has(c.name) && <Badge size="sm" title={txt.columnsTable.partOfAnIndex}>IDX</Badge>}
                {!c.isPrimaryKey && !c.foreignKey && !indexed.has(c.name) && none}
              </span>
            </td>
            <td className={`${td} text-muted`}>{c.comment ?? none}</td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}
