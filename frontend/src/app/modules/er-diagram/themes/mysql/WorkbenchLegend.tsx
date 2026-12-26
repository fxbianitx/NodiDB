import { LegendItem as Item, ToneLegendItems } from '../legendParts'
import { WorkbenchColumnIcon } from './WorkbenchIcons'
import { common } from '@/app/i18n'
import { txt } from '../../i18n'

const C = 'var(--wb-line)'

/** Relación de ejemplo: izquierda = padre, derecha = hija. */
function Ends({ child = 'many', optional = false, dashed = true }: { child?: 'many' | 'one'; optional?: boolean; dashed?: boolean }) {
  return (
    <svg width="44" height="14" aria-hidden className="shrink-0">
      <line x1={optional ? 10 : 2} y1="7" x2="42" y2="7" stroke={C} strokeWidth="1.1" strokeDasharray={dashed ? '4 3' : undefined} />
      {optional ? <circle cx="6" cy="7" r="3" fill="none" stroke={C} strokeWidth="1.1" /> : <line x1="6" y1="2" x2="6" y2="12" stroke={C} strokeWidth="1.2" />}
      <line x1="10" y1="2" x2="10" y2="12" stroke={C} strokeWidth="1.2" />
      {child === 'many' ? (
        <path d="M 33 7 L 42 2 M 33 7 L 42 7 M 33 7 L 42 12 M 30 2 V 12" stroke={C} strokeWidth="1.2" fill="none" />
      ) : (
        <path d="M 34 2 V 12 M 38 2 V 12" stroke={C} strokeWidth="1.2" />
      )}
    </svg>
  )
}

const col = (o: { isPrimaryKey?: boolean; isForeignKey?: boolean; nullable?: boolean }) => ({ name: '', dataType: '', isPrimaryKey: false, isForeignKey: false, nullable: false, ...o })

export default function WorkbenchLegend() {
  return (
    <>
      <Item symbol={<WorkbenchColumnIcon column={col({ isPrimaryKey: true })} />}>{common.primaryKeyPk}</Item>
      <Item symbol={<WorkbenchColumnIcon column={col({ isForeignKey: true })} />}>{common.foreignKeyFk}</Item>
      <Item symbol={<WorkbenchColumnIcon column={col({})} />}>{txt.workbenchLegend.notNullColumn}</Item>
      <Item symbol={<WorkbenchColumnIcon column={col({ nullable: true })} />}>{txt.workbenchLegend.columnThatAllowsNull}</Item>
      <Item symbol={<Ends />}>{txt.workbenchLegend.n1ToManyOnThe}</Item>
      <Item symbol={<Ends optional />}>{txt.workbenchLegend.oTheFkAllowsNull}</Item>
      <Item symbol={<Ends child="one" />}>{txt.workbenchLegend.n1To1TheFk}</Item>
      <Item symbol={<Ends dashed={false} />}>{txt.workbenchLegend.solidLineIdentifyingRelationshipThe}</Item>
      <ToneLegendItems swatch={(t) => <span className={t === 'parent' ? 'h-3 w-8 rounded-[3px] border-2 border-er-parent bg-[var(--wb-paper)]' : 'h-3 w-8 rounded-[3px] border-2 border-er-child bg-[var(--wb-paper)]'} />} />
    </>
  )
}
