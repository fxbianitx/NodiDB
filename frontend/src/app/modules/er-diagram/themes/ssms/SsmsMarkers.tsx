import { MARKERS_SVG, MARKER_TONES, markerId, markerProps } from '../markerTones'

/** Llave amarilla en el lado «uno» (PK) y «oo» en el lado «muchos» (FK), pegados al borde de la tabla. */
export default function SsmsMarkers() {
  return (
    <svg {...MARKERS_SVG}>
      <defs>
        {MARKER_TONES.map(({ tone }) => (
          <g key={tone}>
            <marker id={markerId('ssms-key', tone)} {...markerProps(22, 12)}>
              <path d="M 10 4.4 H 21.5 V 7.6 H 20 V 10 H 18.4 V 7.6 H 17 V 9.4 H 15.4 V 7.6 H 10 Z" fill="var(--ssms-key)" stroke="var(--ssms-ink)" strokeWidth="0.9" strokeLinejoin="round" />
              <circle cx="5.6" cy="6" r="4.8" fill="var(--ssms-key)" stroke="var(--ssms-ink)" strokeWidth="0.9" />
              <circle cx="4.6" cy="6" r="1.3" fill="var(--ssms-ink)" />
            </marker>
            <marker id={markerId('ssms-inf', tone)} {...markerProps(18, 10)}>
              <circle cx="4.6" cy="5" r="3.7" fill="var(--ssms-paper)" stroke="var(--ssms-ink)" strokeWidth="0.9" />
              <circle cx="12.6" cy="5" r="3.7" fill="var(--ssms-paper)" stroke="var(--ssms-ink)" strokeWidth="0.9" />
            </marker>
          </g>
        ))}
      </defs>
    </svg>
  )
}
