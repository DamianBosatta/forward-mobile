import { repartirLineas, soloMotivosDeVenta } from '../lib/conflictos'

const L = (id: string, productoId: string, cantidad = 1) => ({ id, productoId, cantidad })
const DETALLES = [L('d1', 'p1', 24), L('d2', 'p2', 6), L('d3', 'p3'), L('d4', 'p4')]

describe('repartirLineas', () => {
  it('ata el margen por detalleId y el stock por productoId, nunca por nombre', () => {
    const r = repartirLineas(DETALLES, [
      { motivo: 'StockInsuficiente', texto: 'x', productoNombre: 'Producto p3', productoId: 'p1', cantidadFaltante: 16 },
      { motivo: 'MargenPorDebajoDelMinimo', texto: 'y', productoNombre: 'Producto p1', detalleId: 'd3', productoId: 'p3', precioEfectivo: 1180, precioMinimo: 1350 },
    ] as never)
    expect(r.conLio.map((x) => x.detalle.id)).toEqual(['d1', 'd3'])
    expect(r.sinLio.map((x) => x.id)).toEqual(['d2', 'd4'])
    expect(r.sinVinculo).toBe(false)
  })

  it('el stock se agrupa por producto: pidió es la suma de sus líneas, hay = pidió - faltan', () => {
    const r = repartirLineas([L('a', 'p1', 10), L('b', 'p1', 14), L('c', 'p2')], [
      { motivo: 'StockInsuficiente', texto: 'x', productoId: 'p1', cantidadFaltante: 16 },
    ] as never)
    expect(r.conLio).toHaveLength(2)
    expect(r.conLio[0].conflictos[0]).toMatchObject({ tipo: 'stock', pidio: 24, hay: 8, faltan: 16 })
  })

  it('un número que no llegó no se inventa: sin cantidadFaltante no hay hay ni faltan', () => {
    const r = repartirLineas(DETALLES, [{ motivo: 'StockInsuficiente', texto: 'x', productoId: 'p2' }] as never)
    expect(r.conLio[0].conflictos[0]).toMatchObject({ pidio: 6, hay: null, faltan: null })
  })

  it('la severidad es rojo si alguna es de stock y ámbar si son de precio o descuento', () => {
    const r = repartirLineas(DETALLES, [
      { motivo: 'StockInsuficiente', texto: 'x', productoId: 'p1', cantidadFaltante: 1 },
      { motivo: 'MargenPorDebajoDelMinimo', texto: 'y', detalleId: 'd1' },
      { motivo: 'DescuentoExcedeTope', texto: 'z', detalleId: 'd2' },
    ] as never)
    expect(r.conLio.map((x) => x.severidad)).toEqual(['stock', 'precio'])
    expect(r.conLio[0].conflictos).toHaveLength(2)
  })

  it('sin vínculos (servidor anterior) no filtra nada', () => {
    const r = repartirLineas(DETALLES, [{ motivo: 'StockInsuficiente', texto: 'x', productoNombre: 'Producto p1' }] as never)
    expect(r.sinVinculo).toBe(true)
    expect(r.conLio).toHaveLength(0)
    expect(repartirLineas(DETALLES, undefined).sinVinculo).toBe(true)
  })
})

describe('soloMotivosDeVenta', () => {
  it.each([[8, true], [16, true], [32 | 16, true], [16 | 1, false], [16 | 2, false], [4, false], [0, false], [null, false]])('banderas %s => %s', (flags, esperado) => {
    expect(soloMotivosDeVenta(flags)).toBe(esperado)
  })
})
