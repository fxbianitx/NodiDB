import { useDiagramTheme } from '../themes/useDiagramTheme'
import { txt } from '../i18n'

/** Leyenda plegable: explica cada símbolo del diagrama (las entradas las pone el estilo elegido). */
export default function ErLegend({ onCustomize }: { onCustomize?: () => void }) {
  const { Legend, id } = useDiagramTheme()
  return (
    <div className="w-72 rounded-md border border-border bg-panel p-3 text-[length:var(--fs-ui-sm)] text-muted shadow-sm">
      <p className="section-label mb-2 text-faint">{txt.erLegend.legend}</p>
      <ul className="space-y-1.5">
        <Legend />
      </ul>
      <p className="mt-2.5 border-t border-border pt-2 text-faint">
        {txt.erLegend.hoverOverATableOr}
      </p>
      {onCustomize && (
        <button type="button" onClick={onCustomize} className="mt-1.5 cursor-pointer text-accent-text hover:underline">
          {id === 'nodidb' ? txt.erLegend.customizeNotationAndColors : txt.erLegend.changeTheDiagramStyle}
        </button>
      )}
    </div>
  )
}
