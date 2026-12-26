import { MARKERS_SVG, MARKER_TONES, markerId, markerProps } from '../markerTones'

/**
 * Pata de gallo: una barra en el lado "uno" (padre) y tres trazos en el lado "muchos" (hija);
 * "cero o uno" = círculo + barra (padre de una FK que admite NULL).
 */
export default function NodiMarkers() {
  return (
    <svg {...MARKERS_SVG}>
      <defs>
        {MARKER_TONES.map(({ tone, color }) => (
          <g key={tone}>
            <marker id={markerId('one', tone)} {...markerProps(16, 16, 12)}>
              <path d="M 6 2 L 6 14" stroke={color} strokeWidth="1.5" fill="none" />
            </marker>
            <marker id={markerId('many', tone)} {...markerProps(16, 16, 12)}>
              <path d="M 0 8 L 12 2 M 0 8 L 12 8 M 0 8 L 12 14" stroke={color} strokeWidth="1.5" fill="none" />
            </marker>
            <marker id={markerId('zero-one', tone)} {...markerProps(24, 16, 20)}>
              <path d="M 14 2 L 14 14" stroke={color} strokeWidth="1.5" fill="none" />
              <circle cx="6" cy="8" r="3.5" stroke={color} strokeWidth="1.5" fill="var(--er-canvas)" />
            </marker>
          </g>
        ))}
      </defs>
    </svg>
  )
}
