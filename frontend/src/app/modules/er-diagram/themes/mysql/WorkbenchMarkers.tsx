import { MARKERS_SVG, MARKER_TONES, markerId, markerProps } from '../markerTones'

/**
 * Notación de Workbench (pata de gallo):
 * padre obligatorio «||», padre opcional «o|», hija «|<» (uno o muchos) y, en 1 a 1, «||» en los dos lados.
 */
export default function WorkbenchMarkers() {
  return (
    <svg {...MARKERS_SVG}>
      <defs>
        {MARKER_TONES.map(({ tone, color }) => (
          <g key={tone}>
            <marker id={markerId('wb-one', tone)} {...markerProps(16, 12)}>
              <path d="M 8 1.5 V 10.5 M 11.5 1.5 V 10.5" stroke={color} strokeWidth="1.2" />
            </marker>
            <marker id={markerId('wb-zero-one', tone)} {...markerProps(22, 12)}>
              <circle cx="6" cy="6" r="3.4" fill="var(--er-canvas)" stroke={color} strokeWidth="1.1" />
              <path d="M 15 1.5 V 10.5" stroke={color} strokeWidth="1.2" />
            </marker>
            <marker id={markerId('wb-many', tone)} {...markerProps(20, 12)}>
              <path d="M 6 1.5 V 10.5" stroke={color} strokeWidth="1.2" />
              <path d="M 10 6 L 20 1 M 10 6 L 20 6 M 10 6 L 20 11" stroke={color} strokeWidth="1.2" fill="none" />
            </marker>
          </g>
        ))}
      </defs>
    </svg>
  )
}
