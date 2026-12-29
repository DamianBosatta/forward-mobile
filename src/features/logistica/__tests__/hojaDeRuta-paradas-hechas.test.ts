import { EstadoParada, type ParadaDto } from '@/libs/api-client/types'
import type { ParadaCobro } from '@/features/cobros/paradaCobro'
import { PARADA_PROVEEDOR_HECHA, type ParadaProveedor } from '../consola/paradaProveedor'
import { resumenRuta, SIN_ORDEN_LOCAL, textoDeAvance } from '../consola/hojaDeRuta'

const p = (orden: number, estado: ParadaDto['estado'] = EstadoParada.Pendiente) => ({ id: `p${orden}`, orden, estado }) as ParadaDto
const cobro = (orden: number, estado = 1) => ({ id: `c${orden}`, orden, estado }) as ParadaCobro
const proveedor = (orden: number, estado = 1) => ({ id: `v${orden}`, orden, estado }) as ParadaProveedor

const avance = (r: ReturnType<typeof resumenRuta>) => [r.paradasHechas, r.totalParadas]

// Decisión del dueño (29-12-2026): el avance del chofer cuenta todas las paradas del viaje, con un solo número.
describe('resumenRuta: avance en paradas', () => {
  it('entregas y cobros suman aunque los cobros vayan todos al final: 0 de 5', () => {
    const r = resumenRuta([p(1), p(2), p(3)], [cobro(4), cobro(5)])
    expect(r.mixto).toBe(false)
    expect(avance(r)).toEqual([0, 5])
  })

  it('un cobro resuelto cuenta como parada hecha, cobrado o no', () => {
    expect(avance(resumenRuta([p(1), p(2)], [cobro(3, 2), cobro(4, 3)]))).toEqual([2, 4])
  })

  it('una entrega reportada cuenta como hecha, entregada o no', () => {
    expect(avance(resumenRuta([p(1, EstadoParada.Entregado), p(2, EstadoParada.NoEntregado), p(3)]))).toEqual([2, 3])
  })

  it('con el orden compartido cuenta lo mismo', () => {
    const r = resumenRuta([p(1, EstadoParada.Entregado), p(3)], [cobro(2, 2)])
    expect(r.mixto).toBe(true)
    expect(avance(r)).toEqual([2, 3])
  })

  it('las paradas de proveedor también suman', () => {
    expect(avance(resumenRuta([p(2)], [], SIN_ORDEN_LOCAL, [proveedor(1, PARADA_PROVEEDOR_HECHA), proveedor(3)]))).toEqual([1, 3])
  })

  it('un viaje de solo cobros tiene avance', () => {
    expect(avance(resumenRuta([], [cobro(1, 2), cobro(2)]))).toEqual([1, 2])
  })

  it('las entregas se siguen contando aparte: son las que habilitan finalizar', () => {
    const r = resumenRuta([p(1, EstadoParada.Entregado), p(2, EstadoParada.NoEntregado)], [cobro(3)])
    expect([r.hechas, r.total]).toEqual([2, 2])
  })
})

describe('textoDeAvance', () => {
  it.each([
    [0, 5, '0 de 5 paradas'],
    [5, 5, '5 de 5 paradas'],
    [0, 1, '0 de 1 parada'],
  ])('%i de %i se lee "%s"', (hechas, total, texto) => {
    expect(textoDeAvance(hechas, total)).toBe(texto)
  })
})
