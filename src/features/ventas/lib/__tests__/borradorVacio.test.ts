import type { VentaEnCola } from '@/features/venta-sin-senal'
import { MINUTOS_SIN_CAMBIOS, esBorradorVacioAbandonado } from '../borradorVacio'

const AHORA = Date.parse('2026-12-10T15:00:00Z')
const hace = (minutos: number) => new Date(AHORA - minutos * 60_000).toISOString()
const vacio = { id: 'B1-abc', cantidadLineas: 0, fechaModificacion: hace(31) }
const cuando = { leidoEn: AHORA, enUso: false, cola: [] as VentaEnCola[] }
const enCola = (estado: unknown, extra: object = {}) =>
  ({ clave: 'k1', encoladaEn: AHORA, alta: { items: [] }, cliente: {}, visto: { total: 0, precios: {} }, estado, ...extra }) as unknown as VentaEnCola

describe('borrador en 0 abandonado: se oculta y se borra solo si se cumple todo (borradores en cero, S6)', () => {
  it('sin líneas, sin uso, sin cola y sin cambios hace más de 30 minutos: sí', () => {
    expect(MINUTOS_SIN_CAMBIOS).toBe(30)
    expect(esBorradorVacioAbandonado(vacio, cuando)).toBe(true)
    expect(esBorradorVacioAbandonado({ ...vacio, fechaModificacion: hace(30) }, cuando)).toBe(true)
  })

  it.each([
    ['tiene productos (S7)', { cantidadLineas: 1 }],
    ['no se sabe cuántas líneas tiene', { cantidadLineas: undefined as unknown as number }],
    ['cambió hace menos de 30 minutos', { fechaModificacion: hace(29) }],
    ['su fecha está en el futuro', { fechaModificacion: hace(-5) }],
    ['su fecha no se entiende', { fechaModificacion: 'ayer' }],
    ['no trae fecha', { fechaModificacion: undefined as unknown as string }],
    ['su fecha no dice la zona', { fechaModificacion: '2026-12-10T11:00:00' }],
  ])('%s: no', (_, cambio) => {
    expect(esBorradorVacioAbandonado({ ...vacio, ...cambio }, cuando)).toBe(false)
  })

  it('es el de la venta en curso o se está editando: no', () => {
    expect(esBorradorVacioAbandonado(vacio, { ...cuando, enUso: true })).toBe(false)
  })

  it.each([
    ['lo creó la cola y todavía no le cargó las líneas', enCola({ tipo: 'esperando', fase: { paso: 'borradorCreado', ventaId: 'b1-ABC', version: 1, totalServidor: null }, intentos: 0 })],
    ['la cola está creando uno (puede ser este)', enCola({ tipo: 'esperando', fase: { paso: 'creandoBorrador', desde: AHORA, totalServidor: null }, intentos: 0 })],
    ['la cola lo dejó en Borradores para revisar', enCola({ tipo: 'enBorradores', ventaId: 'B1-ABC', totalServidor: null })],
    ['es el de una venta que todavía no se envió (S8)', enCola({ tipo: 'esperando', fase: { paso: 'nueva' }, intentos: 0 }, { borradorId: 'b1-abc' })],
    ['es el de una venta para revisar (S8)', enCola({ tipo: 'revisar', mensaje: 'x' }, { borradorId: 'b1-abc' })],
  ])('%s: no', (_, venta) => {
    expect(esBorradorVacioAbandonado(vacio, { ...cuando, cola: [venta] })).toBe(false)
  })

  it('una cola con otra venta no lo frena', () => {
    const otra = enCola({ tipo: 'esperando', fase: { paso: 'nueva' }, intentos: 0 }, { borradorId: 'otro' })
    expect(esBorradorVacioAbandonado(vacio, { ...cuando, cola: [otra] })).toBe(true)
  })

  it('la fecha con desfase horario también vale', () => {
    expect(esBorradorVacioAbandonado({ ...vacio, fechaModificacion: '2026-12-10T11:20:00.123-03:00' }, cuando)).toBe(true)
  })
})
