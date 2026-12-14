import { EstadoParada, type ParadaDto } from '@/libs/api-client/types'
import { conAccionesEnCola } from '../cola/conAccionesEnCola'
import type { AccionEnCola } from '../cola/colaConsola'
import { resumenRuta } from '../consola/hojaDeRuta'

const p = (id: string, orden: number, cliente: string, direccion: string, estado: number = EstadoParada.Pendiente) =>
  ({ id, orden, clienteNombre: cliente, direccion, estado }) as unknown as ParadaDto
const ids = (items: { parada: ParadaDto }[]) => items.map((i) => i.parada.id)
const L = (id: string, orden: number, estado?: number) => p(id, orden, 'López Limpieza', 'Av. Mitre 1234', estado)

describe('resumenRuta: dos pedidos del mismo cliente', () => {
  it('la próxima es el remito 1; el 2 queda en espera y el grupo se dibuja en la próxima', () => {
    const r = resumenRuta([p('k', 1, 'Kiosco', 'San Martín 90'), L('a', 2), L('b', 3)])
    expect(r.proxima?.parada.id).toBe('k')
    expect(ids(r.despues as never)).toEqual(['a', 'b'])
    expect(r.grupos).toHaveLength(1)
    expect(r.grupos[0].lugar).toBe('despues')
    expect(r.grupos[0].miembros.map((m) => m.parada.id)).toEqual(['a', 'b'])
  })

  it.each([EstadoParada.Entregado, EstadoParada.NoEntregado])('al cerrar el remito 1 (estado %s) la próxima pasa a ser el 2, antes que las otras paradas', (estado) => {
    const r = resumenRuta([L('a', 1, estado), p('k', 2, 'Kiosco', 'San Martín 90'), L('b', 3)])
    expect(r.proxima?.parada.id).toBe('b')
    expect(r.grupos[0].lugar).toBe('proxima')
    expect(r.grupos[0].cerrados).toBe(1)
  })

  it('con los dos pedidos separados en la ruta, el 2 va pegado al 1', () => {
    const r = resumenRuta([L('a', 1), p('k', 2, 'Kiosco', 'San Martín 90'), L('b', 3)])
    expect(r.proxima?.parada.id).toBe('a')
    expect(ids(r.despues as never)).toEqual(['b', 'k'])
  })

  it('el 2 nunca es la próxima mientras el 1 siga pendiente, ni con "Ir ahora"', () => {
    const r = resumenRuta([L('a', 1), L('b', 2)], [], { pospuestas: {}, irAhora: 'b' })
    expect(r.proxima?.parada.id).toBe('a')
  })

  it('con el 1 pospuesto, el 2 no se habilita: la próxima es la pospuesta', () => {
    const r = resumenRuta([L('a', 1), L('b', 2)], [], { pospuestas: { a: 1000 }, irAhora: null })
    expect(r.proxima?.parada.id).toBe('a')
    expect(ids(r.despues as never)).toEqual(['b'])
  })

  it('estado final: 2 de 2 cerrados, sin próxima, y el grupo va en Hechas', () => {
    const r = resumenRuta([L('a', 1, EstadoParada.Entregado), L('b', 2, EstadoParada.NoEntregado)])
    expect(r.proxima).toBeNull()
    expect(r.grupos[0]).toMatchObject({ cerrados: 2, completo: true, lugar: 'reportadas' })
  })

  describe('sin señal', () => {
    const accion = (paradaId: string, tipo: 'entrega' | 'noEntrega', estado: AccionEnCola['estado']) =>
      ({ clave: 'k' + paradaId, hojaDeRutaId: 'h', paradaId, tipo, cuerpo: {}, encoladaEn: 1, estado }) as unknown as AccionEnCola

    it.each(['entrega', 'noEntrega'] as const)('un remito 1 encolado (%s) ya cuenta como cerrado y habilita el 2', (tipo) => {
      const detalles = conAccionesEnCola([L('a', 1), L('b', 2)], [accion('a', tipo, { tipo: 'esperando', intentos: 0 })])
      expect(resumenRuta(detalles).proxima?.parada.id).toBe('b')
    })

    it('un remito 1 que el servidor rechazó (para revisar) no se da por cerrado: el 2 sigue en espera', () => {
      const detalles = conAccionesEnCola([L('a', 1), L('b', 2)], [accion('a', 'entrega', { tipo: 'revisar' } as never)])
      expect(resumenRuta(detalles).proxima?.parada.id).toBe('a')
    })
  })

  it('las paradas de un solo pedido no cambian: sin grupos y en el mismo orden de siempre', () => {
    const r = resumenRuta([p('a', 1, 'Uno', 'D1'), p('b', 2, 'Dos', 'D2'), p('c', 3, 'Tres', 'D3')])
    expect(r.grupos).toEqual([])
    expect(r.proxima?.parada.id).toBe('a')
    expect(ids(r.despues as never)).toEqual(['b', 'c'])
  })
})
