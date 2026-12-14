import { aAlta, type Cabecera } from '../lib/payload'
import { METODO_ENTREGA } from '@/features/ventas/lib/venta-form-retiro'
import type { LineaCarrito } from '../lib/carrito'
import { producto } from '../__testing__/producto'

const linea: LineaCarrito = { productoId: 'p1', producto: producto({ disponible: 10 }), cantidad: 2, descuentoPct: 0 }
const datos = { clienteId: 'c1', depositoId: 'd1', esPedido: true, claveIdempotencia: 'k1' }
const comun: Cabecera = { metodoEntrega: METODO_ENTREGA.Logistica, fecha: '2026-12-15', flete: 4500, observaciones: '' }

describe('alta de venta directa (entregaInmediata)', () => {
  it('la venta común sigue mandando entregaInmediata en false, con su fecha y su flete', () => {
    const p = aAlta([linea], 0, comun, datos)
    expect(p.entregaInmediata).toBe(false)
    expect(p.metodoEntrega).toBe(METODO_ENTREGA.Logistica)
    expect(p.fechaEntrega).toBe('2026-12-15')
    expect(p.cargoFlete).toBe(4500)
  })

  it('con el interruptor viaja entregaInmediata en true, retiro en el local, sin fecha ni flete', () => {
    const p = aAlta([linea], 0, { ...comun, entregaInmediata: true }, datos)
    expect(p.entregaInmediata).toBe(true)
    expect(p.metodoEntrega).toBe(METODO_ENTREGA.RetiroEnLocal)
    expect(p.fechaEntrega).toBeUndefined()
    expect(p.cargoFlete).toBeUndefined()
  })
})
