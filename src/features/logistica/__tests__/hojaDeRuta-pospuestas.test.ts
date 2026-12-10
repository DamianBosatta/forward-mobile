import { EstadoParada, type ParadaDto } from '@/libs/api-client/types'
import type { ParadaCobro } from '@/features/cobros/paradaCobro'
import { avisoDePosponer, resumenRuta, type ItemRuta, type OrdenLocal } from '../consola/hojaDeRuta'

const entrega = (id: string, orden: number, estado: ParadaDto['estado'] = EstadoParada.Pendiente) =>
  ({ id, orden, estado, direccion: `Calle ${id}`, clienteNombre: `Cliente ${id}` }) as ParadaDto
const cobro = (id: string, orden: number, estado = 1) => ({ id, orden, estado, clienteNombre: id, direccion: `Cobro ${id}` }) as ParadaCobro

const idDe = (i: ItemRuta) => ('cobro' in i ? i.cobro.id : i.parada.id)
const orden = (pospuestas: Record<string, number>, irAhora: string | null = null): OrdenLocal => ({ pospuestas, irAhora })
const proximaId = (r: ReturnType<typeof resumenRuta>) => (r.proxima ?? r.proximaCobro) && idDe((r.proxima ?? r.proximaCobro)!)

// Regla del dueño (2026-12-09): "Volver más tarde" deja la parada en la ruta, sin cerrarla, y sigue la próxima.
describe('resumenRuta con paradas pospuestas', () => {
  const ruta = [entrega('A', 1), entrega('B', 2), entrega('C', 3)]

  it('la parada pospuesta sale de la secuencia: la próxima es la siguiente', () => {
    const r = resumenRuta(ruta, [], orden({ A: 1000 }))
    expect(proximaId(r)).toBe('B')
    expect(r.despues.map(idDe)).toEqual(['C'])
  })

  it('conserva su número original (el de la oficina y el manifiesto): nunca se renumera', () => {
    const r = resumenRuta(ruta, [], orden({ A: 1000 }))
    expect(r.proxima?.numero).toBe(2)
    expect(r.despues.map((i) => i.numero)).toEqual([3])
    expect(r.pospuestas).toEqual([expect.objectContaining({ numero: 1, pospuestaA: 1000, parada: expect.objectContaining({ id: 'A' }) })])
  })

  it('las pospuestas van en el orden en que se pospusieron, no en el del servidor', () => {
    const r = resumenRuta(ruta, [], orden({ A: 3000, B: 1000 }))
    expect(proximaId(r)).toBe('C')
    expect(r.pospuestas.map(idDe)).toEqual(['B', 'A'])
  })

  it('pospuesta otra vez, va al final del grupo con la hora nueva', () => {
    const r = resumenRuta(ruta, [], orden({ A: 5000, B: 2000 }))
    expect(r.pospuestas.map((i) => [idDe(i), i.pospuestaA])).toEqual([['B', 2000], ['A', 5000]])
  })

  it('"Ir ahora" saca la parada del grupo y la hace la próxima, aunque haya otras antes', () => {
    const r = resumenRuta(ruta, [], orden({ A: 1000 }, 'C'))
    expect(proximaId(r)).toBe('C')
    expect(r.proxima?.numero).toBe(3)
    expect(r.despues.map(idDe)).toEqual(['B'])
    expect(r.pospuestas.map(idDe)).toEqual(['A'])
  })

  it('sin otra parada pendiente, las pospuestas pasan a ser la próxima en el orden en que se pospusieron', () => {
    const r = resumenRuta([entrega('A', 1), entrega('B', 2), entrega('C', 3, EstadoParada.Entregado)], [], orden({ A: 2000, B: 1000 }))
    expect(proximaId(r)).toBe('B')
    expect(r.pospuestas.map(idDe)).toEqual(['A'])
    expect(r.despues).toEqual([])
  })

  it('nunca queda "ruta completa" con una pospuesta pendiente: hay próxima parada', () => {
    const r = resumenRuta([entrega('A', 1), entrega('B', 2, EstadoParada.Entregado)], [], orden({ A: 1000 }))
    expect(r.proxima).toMatchObject({ numero: 1, parada: { id: 'A' } })
  })

  it('una sola parada pendiente pospuesta sigue siendo la próxima', () => {
    const r = resumenRuta([entrega('A', 1)], [], orden({ A: 1000 }))
    expect(proximaId(r)).toBe('A')
    expect(r.pospuestas).toEqual([])
  })

  it('el servidor manda: una parada que ya está entregada, no entregada o cobrada deja de contar como pospuesta', () => {
    const r = resumenRuta(
      [entrega('A', 1, EstadoParada.Entregado), entrega('B', 2, EstadoParada.NoEntregado), entrega('C', 4)],
      [cobro('X', 3, 2)],
      orden({ A: 1000, B: 1000, X: 1000 }, 'A'),
    )
    expect(r.pospuestas).toEqual([])
    expect(proximaId(r)).toBe('C')
    expect(r.reportadas.map(idDe).sort()).toEqual(['A', 'B', 'X'])
  })

  it('una parada que el servidor quitó de la hoja no deja nada pospuesto', () => {
    const r = resumenRuta([entrega('B', 2)], [], orden({ A: 1000 }, 'A'))
    expect(proximaId(r)).toBe('B')
    expect(r.pospuestas).toEqual([])
  })

  it('respeta el orden del servidor para el resto aunque la oficina reordene', () => {
    const r = resumenRuta([entrega('A', 1), entrega('B', 5), entrega('C', 3)], [], orden({ A: 1000 }))
    expect(proximaId(r)).toBe('C')
    expect(r.despues.map(idDe)).toEqual(['B'])
  })

  it('los totales y el progreso no cambian: sigue habiendo las mismas entregas pendientes', () => {
    const sin = resumenRuta(ruta, [])
    const con = resumenRuta(ruta, [], orden({ A: 1000, B: 2000 }))
    expect([con.total, con.hechas, con.entregadas, con.totalParadas]).toEqual([sin.total, sin.hechas, sin.entregadas, sin.totalParadas])
  })

  it('sin orden local el resultado es el de siempre', () => {
    const r = resumenRuta(ruta, [])
    expect(proximaId(r)).toBe('A')
    expect(r.despues.map(idDe)).toEqual(['B', 'C'])
    expect(r.pospuestas).toEqual([])
  })

  describe('con el orden compartido (cobros entre las entregas)', () => {
    const entregas = [entrega('A', 1), entrega('B', 3)]
    const cobros = [cobro('X', 2)]

    it('un cobro también se pospone y conserva su número', () => {
      const r = resumenRuta(entregas, cobros, orden({ X: 1000 }))
      expect(r.mixto).toBe(true)
      expect(r.proxima).toMatchObject({ numero: 1 })
      expect(r.despues.map(idDe)).toEqual(['B'])
      expect(r.pospuestas).toEqual([expect.objectContaining({ numero: 2, cobro: expect.objectContaining({ id: 'X' }) })])
    })

    it('sin otra pendiente, el cobro pospuesto pasa a ser la próxima parada (proximaCobro)', () => {
      const r = resumenRuta([entrega('A', 1, EstadoParada.Entregado), entrega('B', 3, EstadoParada.Entregado)], cobros, orden({ X: 1000 }))
      expect(r.proxima).toBeNull()
      expect(r.proximaCobro).toMatchObject({ numero: 2, cobro: { id: 'X' } })
    })
  })

  it('sin orden compartido los cobros no entran en la secuencia: pospuestos no cambian nada', () => {
    // El 1 de la entrega y el 1 del cobro chocan: numeración vieja, el cobro va en su sección.
    const r = resumenRuta([entrega('A', 1)], [cobro('X', 1)], orden({ X: 1000 }))
    expect(r.mixto).toBe(false)
    expect(r.pospuestas).toEqual([])
  })
})

describe('avisoDePosponer', () => {
  const ruta = [entrega('A', 1), entrega('B', 2)]

  it('dice cuál es la próxima parada, con su número y su dirección', () => {
    const r = resumenRuta(ruta, [], orden({ A: 1000 }))
    expect(avisoDePosponer(r, 'A')).toBe('Quedó para más tarde. La próxima es la parada 2: Calle B.')
  })

  it('si era la única pendiente avisa que es la última y sigue siendo la próxima', () => {
    const r = resumenRuta([entrega('A', 1), entrega('B', 2, EstadoParada.Entregado)], [], orden({ A: 1000 }))
    expect(avisoDePosponer(r, 'A')).toBe('Es la última parada que te queda: sigue siendo la próxima.')
  })

  it('sin la parada pendiente en este viaje no avisa nada: ya resuelta, de otro viaje o con la ruta completa', () => {
    const resuelta = resumenRuta([entrega('A', 1, EstadoParada.Entregado), entrega('B', 2)], [], orden({ A: 1000 }))
    expect(avisoDePosponer(resuelta, 'A')).toBeNull()
    expect(avisoDePosponer(resumenRuta(ruta), 'de-otro-viaje')).toBeNull()
    const completa = resumenRuta([entrega('A', 1, EstadoParada.Entregado)], [], orden({ A: 1000 }))
    expect(avisoDePosponer(completa, 'A')).toBeNull()
  })
})
