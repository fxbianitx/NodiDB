import { cn } from '@/app/utils/cn'
import { HEADER_HEIGHT, MORE_ROW_HEIGHT, ROW_HEIGHT } from '../../constants/er.constants'
import { Ends } from '../../components/TableHandles'
import { TABLE_HANDLE } from '../../utils/handles'
import { ToneLabel, highlightColor } from '../toneLabel'
import type { ThemedTableProps } from '../types'
import { common } from '@/app/i18n'
import { txt } from '../../i18n'

/** Grosor del marco gris de la ventana. */
const SSMS_FRAME = 4
/** Alto extra al final: la fila vacía de «nueva columna» (ROW_HEIGHT) más el marco, menos el relleno común. */
export const SSMS_EXTRA_BOTTOM = ROW_HEIGHT

/** Ancho de la columna del selector de fila (donde va la llave). */
const SELECTOR = 22

/** Llave amarilla de clave primaria, vertical, como en el selector de fila de SSMS. */
export function SsmsKeyIcon() {
  return (
    <svg width="9" height="15" viewBox="0 0 9 15" aria-label={common.primaryKey}>
      <circle cx="4.5" cy="4.2" r="3.6" fill="var(--ssms-key)" stroke="var(--ssms-ink)" strokeWidth="0.9" />
      <circle cx="4.5" cy="3.6" r="1.1" fill="var(--ssms-ink)" />
      <path d="M3.6 7.6 V14.2 H5.4 V13 H7 V11.6 H5.4 V10.6 H6.6 V9.2 H5.4 V7.6 Z" fill="var(--ssms-key)" stroke="var(--ssms-ink)" strokeWidth="0.8" strokeLinejoin="round" />
    </svg>
  )
}


/**
 * Tabla con el aspecto de los diagramas de SQL Server Management Studio (vista «Nombres de columna»):
 * marco gris de ventana, nombre en negrita, rejilla blanca con selector de fila, llave en la PK
 * y una fila vacía al final (la de «nueva columna»).
 */
export default function SsmsTable({ table, columns, hiddenCount, canCollapse, linkedColumns, across, selected, tone, onToggle }: ThemedTableProps) {
  // Al pasar el ratón por una tabla, sus padres e hijas se marcan con su color (como en el estilo NodiDB).
  const edge = highlightColor(tone, selected, 'var(--ssms-selected)')
  const isView = table.kind !== 'table'
  const grid = columns.length > 0
  return (
    <div
      className={cn('ssms-table relative h-full overflow-hidden border bg-[var(--ssms-window)] text-[var(--ssms-ink)] transition-opacity')}
      style={{ borderColor: edge ?? 'var(--ssms-window-border)', boxShadow: edge ? `0 0 0 1px ${edge}` : undefined }}
    >
      {/* Panel blanco de la rejilla, metido en el marco gris (biselado claro por dentro). */}
      {grid && (<>
      <span
        className="pointer-events-none absolute border border-[var(--ssms-grid-border)] bg-[var(--ssms-paper)] shadow-[inset_1px_1px_0_var(--ssms-grid-line)]"
        style={{ top: HEADER_HEIGHT, left: SSMS_FRAME, right: SSMS_FRAME, bottom: SSMS_FRAME }}
      />
      <span
        className="pointer-events-none absolute border-r border-[var(--ssms-grid-line)]"
        style={{ top: HEADER_HEIGHT + 1, bottom: SSMS_FRAME + 1, left: SSMS_FRAME + 1, width: SELECTOR }}
      />
      </>)}
      <div
        className={cn('relative flex gap-1.5 overflow-hidden', grid ? 'items-end pb-1' : 'items-center')}
        style={{ height: HEADER_HEIGHT, paddingLeft: SSMS_FRAME + 3, background: selected ? 'var(--ssms-caption-selected)' : undefined }}
      >
        <span className={cn('truncate text-[15px] font-bold leading-[20px]', isView && 'italic')} title={table.id}>{table.name}</span>
        <ToneLabel tone={tone} className="ml-auto mr-1.5 shrink-0 text-[11px] font-semibold leading-[20px]" />
        {across && <Ends column={TABLE_HANDLE} across />}
      </div>
      <div className="relative pt-px">
        {columns.map((c) => (
          <div key={c.name} className="relative flex items-center" style={{ height: ROW_HEIGHT }} title={`${c.name} · ${c.dataType}${c.nullable ? '' : ' · NOT NULL'}`}>
            <span
              className={cn('flex h-[calc(100%-1px)] shrink-0 items-center justify-center', c.isPrimaryKey && 'bg-[var(--ssms-pk-cell)]')}
              style={{ marginLeft: SSMS_FRAME + 1, width: SELECTOR }}
            >
              {c.isPrimaryKey && <SsmsKeyIcon />}
            </span>
            <span
              className="flex h-full min-w-0 flex-1 items-center border-b border-[var(--ssms-window)] pl-2 text-[13px]"
              style={{ marginRight: SSMS_FRAME + 1 }}
            >
              <span className="truncate">{c.name}</span>
            </span>
            {across && linkedColumns.includes(c.name) && <Ends column={c.name} across />}
          </div>
        ))}
        {(hiddenCount > 0 || canCollapse) && (
          <button
            type="button"
            onClick={onToggle}
            className="nodrag relative block w-full cursor-pointer text-left text-[12px] text-[var(--ssms-link)] hover:underline"
            style={{ height: MORE_ROW_HEIGHT, paddingLeft: SSMS_FRAME + SELECTOR + 9 }}
          >
            {canCollapse ? common.showLess : txt.ssmsTable.moreColumns(hiddenCount)}
          </button>
        )}
      </div>
      {!across && <Ends column={TABLE_HANDLE} across={false} />}
    </div>
  )
}
