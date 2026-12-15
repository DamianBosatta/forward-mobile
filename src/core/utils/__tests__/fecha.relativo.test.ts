import { formatRelativeTime } from '@/core/utils/fecha'

// 2026-12-15 15:00 en Argentina (UTC-3) = 18:00Z
const AHORA = Date.parse('2026-12-15T18:00:00Z')
const hace = (ms: number) => new Date(AHORA - ms).toISOString()
const MIN = 60 * 1000
const H = 60 * MIN
const corto = (iso: string) => formatRelativeTime(iso, { corto: true, ahoraMs: AHORA })

describe('formatRelativeTime corto', () => {
  it('menos de 1 minuto es "Recién"', () => {
    expect(corto(hace(30 * 1000))).toBe('Recién')
    expect(corto(hace(-5000))).toBe('Recién')
  })
  it('menos de 60 minutos es "Hace N min"', () => {
    expect(corto(hace(6 * MIN))).toBe('Hace 6 min')
    expect(corto(hace(59 * MIN))).toBe('Hace 59 min')
  })
  it('el mismo día y menos de 24 h es "Hace N h"', () => {
    expect(corto(hace(60 * MIN))).toBe('Hace 1 h')
    expect(corto(hace(5 * H))).toBe('Hace 5 h')
  })
  it('el día calendario anterior argentino es "Ayer", aunque pasaron menos de 24 h', () => {
    expect(corto(hace(20 * H))).toBe('Ayer') // 19:00 de ayer en Argentina
    expect(corto(hace(30 * H))).toBe('Ayer')
  })
  it('usa el día argentino y no el UTC', () => {
    // 2026-12-15T01:00Z = 14/12 22:00 en Argentina; ahora es 15/12 15:00 → Ayer (en UTC sería el mismo día)
    expect(corto('2026-12-15T01:00:00Z')).toBe('Ayer')
  })
  it('antes de ayer es "Hace N días"', () => {
    expect(corto(hace(3 * 24 * H))).toBe('Hace 3 días')
    expect(corto(hace(2 * 24 * H))).toBe('Hace 2 días')
  })
  it('sin fecha válida devuelve "Sin registro"', () => {
    expect(formatRelativeTime(null, { corto: true })).toBe('Sin registro')
  })
})

describe('formatRelativeTime por defecto', () => {
  it('no cambia: texto largo de date-fns', () => {
    expect(formatRelativeTime(new Date(Date.now() - 60 * MIN).toISOString())).toBe('hace alrededor de 1 hora')
  })
})
