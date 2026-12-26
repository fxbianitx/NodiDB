import { describe, expect, it } from 'vitest'
import { defaultFormat, formatTemporal, isUtcZone, monthGrid, parseTemporal, withMonth } from './temporal'

/** Leer y volver a escribir sin cambios debe dar exactamente el mismo texto. */
const roundTrip = (text: string, kind: Parameters<typeof parseTemporal>[1]) => {
  const p = parseTemporal(text, kind)
  return p && formatTemporal(p.parts, p.format, kind)
}

describe('fechas y horas', () => {
  it('conserva el formato con el que llegó cada motor', () => {
    expect(roundTrip('2024-02-03T04:05:06Z', 'date_time_tz')).toBe('2024-02-03T04:05:06Z')
    expect(roundTrip('2024-02-03 04:05:06+02:00', 'date_time_tz')).toBe('2024-02-03 04:05:06+02:00')
    expect(roundTrip('2024-02-03 04:05:06.123456', 'date_time')).toBe('2024-02-03 04:05:06.123456')
    expect(roundTrip('2024-02-29 10:11:12.345', 'date_time')).toBe('2024-02-29 10:11:12.345')
    expect(roundTrip('2024-01-01 10:00', 'date_time')).toBe('2024-01-01 10:00')
    expect(roundTrip('2024-01-01', 'date')).toBe('2024-01-01')
    expect(roundTrip('23:59:59', 'time')).toBe('23:59:59')
    expect(roundTrip('08:30', 'time')).toBe('08:30')
    expect(roundTrip('08:30:00.5', 'time')).toBe('08:30:00.5')
  })

  it('cambia solo lo que se elige y respeta los decimales', () => {
    const p = parseTemporal('2024-01-31 10:00:00.120', 'date_time')!
    expect(formatTemporal({ ...p.parts, day: 5, fraction: '7' }, p.format, 'date_time')).toBe('2024-01-05 10:00:00.700')
    expect(formatTemporal(withMonth(p.parts, 2024, 2), p.format, 'date_time')).toBe('2024-02-29 10:00:00.120')
    expect(formatTemporal(withMonth(p.parts, 2023, 2), p.format, 'date_time')).toBe('2023-02-28 10:00:00.120')
  })

  it('usa el formato del motor si la celda está vacía', () => {
    const parts = { year: 2024, month: 3, day: 9, hour: 7, minute: 5, second: 0, fraction: '' }
    expect(formatTemporal(parts, defaultFormat('date_time'), 'date_time')).toBe('2024-03-09 07:05:00')
    expect(formatTemporal(parts, defaultFormat('date_time_tz'), 'date_time_tz')).toBe('2024-03-09T07:05:00Z')
    expect(formatTemporal(parts, defaultFormat('date'), 'date')).toBe('2024-03-09')
    expect(formatTemporal(parts, defaultFormat('time'), 'time')).toBe('07:05:00')
  })

  it('no inventa fechas que no existen ni entiende lo que no es una fecha', () => {
    expect(parseTemporal('2023-02-29', 'date')).toBeNull()
    expect(parseTemporal('2024-13-01', 'date')).toBeNull()
    expect(parseTemporal('infinity', 'date_time')).toBeNull()
    expect(parseTemporal('25:00', 'time')).toBeNull()
    expect(parseTemporal('', 'date')).toBeNull()
  })

  it('arma el calendario empezando en lunes', () => {
    // Febrero de 2024 empieza en jueves y tiene 29 días.
    const g = monthGrid(2024, 2)
    expect(g[0]).toEqual([0, 0, 0, 1, 2, 3, 4])
    expect(g.flat().filter(Boolean)).toHaveLength(29)
    expect(isUtcZone('Z') && isUtcZone('+00') && isUtcZone('+00:00')).toBe(true)
    expect(isUtcZone('+02:00') || isUtcZone(null)).toBe(false)
  })
})
