import { LegendItem as Item, ToneLegendItems } from '../legendParts'
import { SsmsKeyIcon } from './SsmsTable'
import { common } from '@/app/i18n'
import { txt } from '../../i18n'

const KEY = (
  <g>
    <path d="M7.5 5.6 H15.5 V8.4 H14.3 V10.2 H13 V8.4 H11.8 V9.8 H10.6 V8.4 H7.5 Z" fill="var(--ssms-key)" stroke="var(--ssms-ink)" strokeWidth="0.7" />
    <circle cx="4.4" cy="7" r="3.6" fill="var(--ssms-key)" stroke="var(--ssms-ink)" strokeWidth="0.7" />
    <circle cx="3.7" cy="7" r="1" fill="var(--ssms-ink)" />
  </g>
)

/** Relación al estilo SQL Server: tubo gris, llave en la tabla con la PK y «oo» (o llave, si es 1 a 1) en la de la FK. */
function Ends({ child }: { child: 'many' | 'one' }) {
  return (
    <svg width="44" height="14" aria-hidden className="shrink-0">
      <line x1="2" y1="7" x2="42" y2="7" stroke="var(--ssms-pipe)" strokeWidth="4" />
      <line x1="2" y1="7" x2="42" y2="7" stroke="var(--ssms-pipe-core)" strokeWidth="2" />
      <g transform="translate(16 0) scale(-1 1)">{KEY}</g>
      {child === 'many' ? (
        <g fill="var(--ssms-paper)" stroke="var(--ssms-ink)" strokeWidth="0.8"><circle cx="33" cy="7" r="3" /><circle cx="39.4" cy="7" r="3" /></g>
      ) : (
        <g transform="translate(28 0)">{KEY}</g>
      )}
    </svg>
  )
}

export default function SsmsLegend() {
  return (
    <>
      <Item symbol={<SsmsKeyIcon />}>{common.primaryKeyPk}</Item>
      <Item symbol={<Ends child="many" />}>{txt.ssmsLegend.n1ToManyTheKey}</Item>
      <Item symbol={<Ends child="one" />}>{txt.ssmsLegend.n1To1AKey}</Item>
      <Item symbol={<span className="h-3 w-8 border border-[var(--ssms-selected)] bg-[var(--ssms-caption-selected)]" />}>{txt.ssmsLegend.blueBorderSelectedTable}</Item>
      <ToneLegendItems swatch={(t) => <span className={t === 'parent' ? 'h-3 w-8 border-2 border-er-parent bg-[var(--ssms-paper)]' : 'h-3 w-8 border-2 border-er-child bg-[var(--ssms-paper)]'} />} />
      <Item symbol={<span className="text-[11px] italic">{txt.ssmsLegend.viewSample}</span>}>{txt.ssmsLegend.viewNameInItalics}</Item>
    </>
  )
}
