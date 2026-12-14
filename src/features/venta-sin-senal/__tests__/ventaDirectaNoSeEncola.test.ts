import type { AltaVenta } from '@/features/venta-nueva/lib/payload'

const mockDisco = new Map<string, string>()
jest.mock('@/core/utils/storage', () => ({
  storage: { set: (k: string, v: string) => mockDisco.set(k, v), getString: (k: string) => mockDisco.get(k), remove: (k: string) => mockDisco.delete(k) },
}))

import { leerCola } from '../lib/cola'
import { encolarSiFaltaSenal } from '../lib/encolarSinSenal'

const alta = (extra: Partial<AltaVenta> = {}): AltaVenta => ({
  clienteId: 'c1', depositoId: 'd1', tipoOperacion: 2, metodoEntrega: 1, entregaInmediata: false,
  descuentoGeneral: 0, items: [{ productoId: 'p1', cantidad: 6, descuentoPorcentaje: 0 }], claveIdempotencia: 'mobile-abc', ...extra,
})
const datos = (extra: Partial<AltaVenta> = {}) => ({ alta: alta(extra), cliente: { direccion: 'Alem 3669' }, visto: { total: 570, precios: { p1: 100 } } })
const sinRed = () => new TypeError('Network request failed')

beforeEach(() => mockDisco.clear())

describe('una venta directa nunca entra a la cola sin señal', () => {
  it('sin red, la venta directa no se encola', () => {
    expect(encolarSiFaltaSenal('u1', sinRed(), datos({ entregaInmediata: true, metodoEntrega: 2 }))).toBeNull()
    expect(leerCola('u1')).toHaveLength(0)
  })

  it('la venta común sin red sigue encolándose', () => {
    expect(encolarSiFaltaSenal('u1', sinRed(), datos())).not.toBeNull()
    expect(leerCola('u1')).toHaveLength(1)
  })
})
