import type { NodeHandle } from '@xyflow/react'
import { ER_TONE_COLORS, HEADER_HEIGHT } from '../constants/er.constants'
import type { ErTone } from '../types/er.types'

interface Props {
  /** Puntos de conexión ya calculados (nodeHandles). */
  handles: NodeHandle[]
  name: string
  tone: ErTone
  selected: boolean
  isView: boolean
}

/**
 * Tabla simplificada para el zoom lejano: solo el marco y el nombre, del mismo tamaño que la completa.
 * A esa distancia las columnas no se leen y cada tabla completa son ~100 elementos: al recorrer un esquema
 * de cientos de tablas (p. ej. arrastrando el minimapa) montarlas y desmontarlas sin parar agotaba la memoria.
 * Los colores salen de --er-lite-* (cada estilo puede definirlos) o, si no, de los del tema.
 */
export default function LiteTable({ handles, name, tone, selected, isView }: Props) {
  const border = selected ? ER_TONE_COLORS.focus : tone === 'normal' ? 'var(--er-lite-border, var(--er-node-border))' : ER_TONE_COLORS[tone]
  return (
    <div
      className="relative h-full overflow-hidden rounded-md border-2 bg-[var(--er-lite-bg,var(--er-node-bg))]"
      style={{ borderColor: border, borderStyle: isView ? 'dashed' : 'solid' }}
    >
      <div
        className="truncate px-2.5 font-mono text-[22px] font-semibold leading-[30px] text-[var(--er-lite-ink,var(--text))]"
        style={{ height: HEADER_HEIGHT, background: 'var(--er-lite-header, var(--er-node-header))' }}
      >
        {name}
      </div>
      {/*
        React Flow mide los puntos de cada tabla al montarla (busca .source/.target con data-handleid y
        data-handlepos). Aquí basta un div vacío por punto, sin el componente Handle, que es más pesado.
      */}
      {handles.map((h) => (
        <div
          key={`${h.type}:${h.id}`}
          className={`${h.type} pointer-events-none absolute`}
          data-handleid={h.id}
          data-handlepos={h.position}
          style={{ left: h.x, top: h.y, width: h.width, height: h.height }}
        />
      ))}
    </div>
  )
}
