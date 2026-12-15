import { aAlta, aAutoguardado, type Cabecera } from '../lib/payload'
import { cabeceraDesdeVenta } from '../lib/hidratar'
import { METODO_ENTREGA } from '@/features/ventas/lib/venta-form-retiro'
import { fechaEntregaPorDefecto, tiraDeDias } from '../lib/calendario'
import type { LineaCarrito } from '../lib/carrito'
import { producto } from '../__testing__/producto'

/** Retiro en el local sin entrega inmediata: el pedido se prepara y se empaca para el día elegido. */
const linea: LineaCarrito = { productoId: 'p1', producto: producto({ disponible: 10 }), cantidad: 2, descuentoPct: 0 }
const datos = { clienteId: 'c1', depositoId: 'd1', esPedido: true, claveIdempotencia: 'k1' }
const retiro: Cabecera = { metodoEntrega: METODO_ENTREGA.RetiroEnLocal, fecha: '2026-12-16', flete: 0, observaciones: '' }
const TODOS = { lunes: true, martes: true, miercoles: true, jueves: true, viernes: true, sabado: true, domingo: false }
const ahora = Date.parse('2026-12-15T15:00:00Z') // martes 15 en Argentina

describe('retiro en el local con fecha', () => {
  it('el alta de un retiro sin entrega inmediata manda su fecha', () => {
    const p = aAlta([linea], 0, retiro, datos)
    expect(p.metodoEntrega).toBe(METODO_ENTREGA.RetiroEnLocal)
    expect(p.entregaInmediata).toBe(false)
    expect(p.fechaEntrega).toBe('2026-12-16')
    expect(p).not.toHaveProperty('cargoFlete')
  })

  it('el autoguardado del borrador conserva la fecha del retiro', () => {
    expect(aAutoguardado([linea], 0, retiro).fechaEntrega).toBe('2026-12-16')
  })

  it('con entrega inmediata no viaja fecha', () => {
    const p = aAlta([linea], 0, { ...retiro, entregaInmediata: true }, datos)
    expect(p.entregaInmediata).toBe(true)
    expect(p).not.toHaveProperty('fechaEntrega')
  })

  it('logística sigue mandando fecha y flete', () => {
    const p = aAlta([linea], 0, { ...retiro, metodoEntrega: METODO_ENTREGA.Logistica, flete: 300 }, datos)
    expect(p).toMatchObject({ fechaEntrega: '2026-12-16', cargoFlete: 300 })
  })

  it('un borrador de retiro con fecha vuelve con su fecha', () => {
    const cab = cabeceraDesdeVenta({ metodoEntrega: 2, metodoEntregaNombre: 'RetiroEnLocal', fechaEntrega: '2026-12-16T00:00:00', cargoFleteAmount: 0, observaciones: '' } as never)
    expect(cab).toMatchObject({ metodoEntrega: METODO_ENTREGA.RetiroEnLocal, fecha: '2026-12-16' })
  })

  it('el retiro propone hoy si hay entregas hoy; si no, el próximo día hábil', () => {
    expect(fechaEntregaPorDefecto(ahora, { dias: TODOS, feriados: [] }, 0)).toBe('2026-12-15')
    expect(fechaEntregaPorDefecto(ahora, { dias: TODOS, feriados: [{ fecha: '2026-12-15' }] }, 0)).toBe('2026-12-16')
    expect(fechaEntregaPorDefecto(ahora, { dias: TODOS, feriados: [] })).toBe('2026-12-16')
  })

  it('la tira del retiro arranca hoy; la de logística, mañana', () => {
    expect(tiraDeDias(ahora, { dias: TODOS, feriados: [] }, 3, 0).map((d) => d.dia)).toEqual(['2026-12-15', '2026-12-16', '2026-12-17'])
    expect(tiraDeDias(ahora, { dias: TODOS, feriados: [] }, 2)[0].dia).toBe('2026-12-16')
  })
})
