import { cn } from '@/app/utils/cn'
import { HEADER_HEIGHT, MORE_ROW_HEIGHT, NODE_PADDING_BOTTOM, ROW_HEIGHT } from '../../constants/er.constants'
import { Ends } from '../../components/TableHandles'
import { TABLE_HANDLE } from '../../utils/handles'
import { ToneLabel, highlightColor } from '../toneLabel'
import type { ThemedTableProps } from '../types'
import { Caret, WorkbenchColumnIcon, WorkbenchTableIcon } from './WorkbenchIcons'
import { workbenchType } from './workbenchType'
import { common } from '@/app/i18n'
import { txt } from '../../i18n'

/** Barra gris «Indexes» y franja azul inferior. */
const INDEXES_BAR = 18
const BOTTOM_STRIP = 8
/** Alto extra al final de la tabla (lo usa el layout). */
export const WORKBENCH_EXTRA_BOTTOM = INDEXES_BAR + BOTTOM_STRIP

const HEADER_BG = 'var(--wb-header)'

/**
 * Tabla con el aspecto de los diagramas EER de MySQL Workbench: esquinas redondeadas, cabecera azul con icono,
 * nombre y ▼, columnas «nombre TIPO» con su rombo, barra «Indexes» y franja azul al pie.
 */
export default function WorkbenchTable({ table, columns, hiddenCount, canCollapse, linkedColumns, across, selected, tone, onToggle }: ThemedTableProps) {
  const grid = columns.length > 0
  const isView = table.kind !== 'table'
  const edge = highlightColor(tone, selected, 'var(--wb-selected)')
  return (
    <div
      className={cn('wb-table relative flex h-full flex-col overflow-hidden rounded-[7px] border bg-[var(--wb-table-bg)] text-[var(--wb-ink)] transition-opacity')}
      style={{
        borderColor: edge ?? 'var(--wb-border)',
        boxShadow: edge ? `0 0 0 1px ${edge}` : 'var(--wb-shadow)',
      }}
    >
      <div className="relative flex shrink-0 items-center gap-1.5 border-b border-[var(--wb-border)] px-2" style={{ height: HEADER_HEIGHT, background: HEADER_BG }}>
        <WorkbenchTableIcon />
        <span className={cn('truncate text-[13px] font-bold', isView && 'italic')} title={table.id}>{table.name}</span>
        <span className="min-w-1 flex-1" />
        <ToneLabel tone={tone} className="shrink-0 text-[11px] font-bold" />
        <Caret dir="down" />
        {across && <Ends column={TABLE_HANDLE} across />}
      </div>
      {grid && (
        <>
          <div className="relative min-h-0 flex-1 pt-px" style={{ paddingBottom: NODE_PADDING_BOTTOM }}>
            {columns.map((c) => (
              <div key={c.name} className="relative flex items-center gap-1.5 px-2 text-[12px]" style={{ height: ROW_HEIGHT }} title={c.nullable ? txt.workbenchTable.allowsNull : 'NOT NULL'}>
                <span className="flex w-3 shrink-0 justify-center"><WorkbenchColumnIcon column={c} /></span>
                <span className="min-w-0 truncate">
                  {c.name} <span className="text-[var(--wb-type)]">{workbenchType(c.dataType)}</span>
                </span>
                {across && linkedColumns.includes(c.name) && <Ends column={c.name} across />}
              </div>
            ))}
            {(hiddenCount > 0 || canCollapse) && (
              <button type="button" onClick={onToggle} className="nodrag block w-full cursor-pointer pl-[26px] text-left text-[11.5px] text-[var(--wb-link)] hover:underline" style={{ height: MORE_ROW_HEIGHT }}>
                {canCollapse ? common.showLess : txt.workbenchTable.moreColumns(hiddenCount)}
              </button>
            )}
          </div>
          <div
            className="flex shrink-0 items-center justify-between border-t border-[var(--wb-indexes-border)] px-2 text-[11.5px] font-bold text-[var(--wb-indexes-fg)] [text-shadow:var(--wb-indexes-text-shadow)]"
            style={{ height: INDEXES_BAR, background: 'var(--wb-indexes-bg)' }}
          >
            Indexes
            <Caret dir="right" />
          </div>
          <div className="shrink-0 border-t border-[var(--wb-border)]" style={{ height: BOTTOM_STRIP, background: HEADER_BG }} />
        </>
      )}
      {!across && <Ends column={TABLE_HANDLE} across={false} />}
    </div>
  )
}
