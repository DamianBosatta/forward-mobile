import { EstadoParada, type ParadaDto } from '@/libs/api-client/types'
import type { ParadaCobro } from '@/features/cobros/paradaCobro'
import { resumenRuta, type CobroNumerado, type ParadaNumerada } from '../consola/hojaDeRuta'

const entrega = (id: string, orden: number, estado: ParadaDto['estado'] = EstadoParada.Pendiente) => ({ id, orden, estado }) as ParadaDto
const cobro = (id: string, orden: number, estado = 1) => ({ id, orden, estado, clienteNombre: id, direccion: id }) as ParadaCobro

const idDe = (i: ParadaNumerada | CobroNumerado) => ('cobro' in i ? i.cobro.id : i.parada.id)
const todas = (r: ReturnType<typeof resumenRuta>) => [
  ...(r.proxima ? [r.proxima] : []),
  ...(r.proximaCobro ? [r.proximaCobro] : []),
  ...r.despues,
  ...r.reportadas,
]

describe('resumenRuta con cobros: un solo orden (backend nuevo)', () => {
  it('mezcla entregas y cobros en el orden real, con el número que muestran la oficina y el manifiesto', () => {
    // A(1), cobro X(2), B(3): antes B se veía como 2 y X como 3.
    const r = resumenRuta([entrega('A', 1), entrega('B', 3)], [cobro('X', 2)])
    expect(r.mixto).toBe(true)
    expect(r.proxima).toMatchObject({ numero: 1, parada: { id: 'A' } })
    expect(r.despues.map((i) => [idDe(i), i.numero])).toEqual([['X', 2], ['B', 3]])
    expect(r.totalParadas).toBe(3)
  })

  it('la próxima parada es la primera pendiente de la lista mezclada, sea entrega o cobro', () => {
    const conA = resumenRuta([entrega('A', 1, EstadoParada.Entregado), entrega('B', 3)], [cobro('X', 2)])
    expect(conA.proxima).toBeNull()
    expect(conA.proximaCobro).toMatchObject({ numero: 2, cobro: { id: 'X' } })
    expect(conA.despues.map(idDe)).toEqual(['B'])
    expect(conA.reportadas.map(idDe)).toEqual(['A'])

    const conX = resumenRuta([entrega('A', 1, EstadoParada.Entregado), entrega('B', 3)], [cobro('X', 2, 2)])
    expect(conX.proximaCobro).toBeNull()
    expect(conX.proxima).toMatchObject({ numero: 3, parada: { id: 'B' } })
    expect(conX.reportadas.map(idDe)).toEqual(['A', 'X'])
  })

  it('un cobro cerrado sin cobrar también cuenta como hecho', () => {
    const r = resumenRuta([entrega('A', 2)], [cobro('X', 1, 3)])
    expect(r.proxima).toMatchObject({ numero: 2 })
    expect(r.reportadas.map(idDe)).toEqual(['X'])
  })

  it('el progreso sigue siendo de entregas: los cobros no suman a "entregadas" ni al total', () => {
    const r = resumenRuta([entrega('A', 1, EstadoParada.Entregado), entrega('B', 3)], [cobro('X', 2, 2)])
    expect(r.total).toBe(2)
    expect(r.entregadas).toBe(1)
    expect(r.hechas).toBe(1)
  })

  it('ninguna parada se pierde ni se repite', () => {
    const r = resumenRuta([entrega('A', 1), entrega('B', 3), entrega('C', 5, EstadoParada.Entregado)], [cobro('X', 2), cobro('Y', 4, 2)])
    const ids = todas(r).map(idDe)
    expect(ids.sort()).toEqual(['A', 'B', 'C', 'X', 'Y'])
    expect(new Set(ids).size).toBe(5)
  })
})

describe('resumenRuta con cobros: numeración del backend anterior (se ve como hoy)', () => {
  it('con números repetidos entre entregas y cobros: entregas primero, cobros al final, numeradas como hoy', () => {
    // Producción hoy: entregas 1..2 y el cobro con su propia numeración (choca con la entrega 1).
    const r = resumenRuta([entrega('A', 1), entrega('B', 2)], [cobro('X', 1)])
    expect(r.mixto).toBe(false)
    expect(r.proxima).toMatchObject({ numero: 1, parada: { id: 'A' } })
    expect(r.proximaCobro).toBeNull()
    expect(r.despues.map((i) => [idDe(i), i.numero])).toEqual([['B', 2]])
    expect(r.totalParadas).toBe(2)
  })

  it('un hueco en las entregas (números que no son 1..N+M) tampoco se mezcla: nada cambia respecto de hoy', () => {
    // Backend anterior: cobro = cantidad de entregas + i + 1 = 4; la entrega con orden 5 deja un hueco en el 3.
    const r = resumenRuta([entrega('A', 1), entrega('B', 2), entrega('C', 5)], [cobro('X', 4)])
    expect(r.mixto).toBe(false)
    expect(r.despues.map((i) => [idDe(i), i.numero])).toEqual([['B', 2], ['C', 3]])
  })

  it('sin cobros es exactamente lo de siempre (renumera 1..N)', () => {
    const r = resumenRuta([entrega('A', 4), entrega('B', 9)], [])
    expect(r.mixto).toBe(false)
    expect(r.proxima).toMatchObject({ numero: 1, parada: { id: 'A' } })
    expect(r.despues.map((i) => i.numero)).toEqual([2])
  })

  it('con los cobros todos al final (entregas 1..N, cobros N+1..N+M) no hay nada que mezclar: queda como hoy', () => {
    const r = resumenRuta([entrega('A', 1), entrega('B', 2)], [cobro('X', 3), cobro('Y', 4)])
    expect(r.mixto).toBe(false)
    expect(r.despues.map((i) => [idDe(i), i.numero])).toEqual([['B', 2]])
  })

  it('las entregas no se pierden ni se repiten aunque los números choquen (los cobros los dibuja su sección, ver consola-orden-mixto)', () => {
    const r = resumenRuta([entrega('A', 1), entrega('B', 1), entrega('C', 2, EstadoParada.NoEntregado)], [cobro('X', 1), cobro('Y', 1, 2)])
    expect(r.mixto).toBe(false)
    expect(todas(r).map(idDe).sort()).toEqual(['A', 'B', 'C'])
  })
})
