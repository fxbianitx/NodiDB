import type { ReactNode } from 'react'
import { txt } from '../i18n'

/** Fila de la leyenda: símbolo a la izquierda, explicación a la derecha. */
export function LegendItem({ symbol, children }: { symbol: ReactNode; children: ReactNode }) {
  return (
    <li className="flex items-center gap-2.5">
      <span className="flex w-11 shrink-0 justify-center">{symbol}</span>
      <span>{children}</span>
    </li>
  )
}

/** Entradas comunes a todos los estilos: el resaltado de padres e hijas. */
export function ToneLegendItems({ swatch }: { swatch: (tone: 'parent' | 'child') => ReactNode }) {
  return (
    <>
      <LegendItem symbol={swatch('parent')}>{txt.legendParts.onHover} <b className="font-medium text-er-parent">{txt.legendParts.parents}</b> {txt.legendParts.tablesItPointsTo}</LegendItem>
      <LegendItem symbol={swatch('child')}>{txt.legendParts.onHover} <b className="font-medium text-er-child">{txt.legendParts.children}</b> {txt.legendParts.tablesThatReferenceIt}</LegendItem>
    </>
  )
}
