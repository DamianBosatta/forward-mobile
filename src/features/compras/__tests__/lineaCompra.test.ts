import { cantidadValida, lineaDesdeDetalle, nombreDeEmpaque, pasoDeCantidad, resumenDeBultos, textoDeLinea, totalCompra, type LineaCompra } from '../lib/lineaCompra'

const linea = (p: Partial<LineaCompra>): LineaCompra => ({ productoId: 'p', nombre: 'P', cantidad: 1, unidad: 'Unidad', unidadesPorUnidad: 1, costoUnitario: 10, ...p })

describe('textoDeLinea', () => {
  it('por unidad dice solo las unidades', () => {
    expect(textoDeLinea(linea({ cantidad: 240 }))).toBe('240 u')
  })
  it('por bulto dice los bultos, lo que trae cada uno y las unidades', () => {
    expect(textoDeLinea(linea({ cantidad: 20, unidad: 'Bulto', unidadesPorUnidad: 12 }))).toBe('20 bultos × 12 = 240 u')
  })
  it('un solo bulto va en singular', () => {
    expect(textoDeLinea(linea({ cantidad: 1, unidad: 'Bulto', unidadesPorUnidad: 12 }))).toBe('1 bulto × 12 = 12 u')
  })
  it('por bulto madre dice bultos madre', () => {
    expect(textoDeLinea(linea({ cantidad: 5, unidad: 'BultoMadre', unidadesPorUnidad: 48 }))).toBe('5 bultos madre × 48 = 240 u')
  })
  it('un bulto de una unidad se dice como unidades', () => {
    expect(textoDeLinea(linea({ cantidad: 3, unidad: 'Bulto', unidadesPorUnidad: 1 }))).toBe('3 u')
  })
})

describe('nombreDeEmpaque', () => {
  it('singular y plural de cada empaque', () => {
    expect(nombreDeEmpaque('BultoMadre')).toBe('Bulto madre')
    expect(nombreDeEmpaque('Bulto', true)).toBe('Bultos')
  })
})

describe('medida de compra igual que venta', () => {
  it('un borrador guardado en Pack se relee en unidades (ya no hay nivel Pack)', () => {
    const l = lineaDesdeDetalle({ productoId: 'p', nombreProducto: 'X', cantidad: 16, cantidadIngresada: 2, unidadCompra: 'Pack', costoUnitarioBaseAmount: 10, moneda: 'ARS' } as never)
    expect(l).toEqual(expect.objectContaining({ unidad: 'Unidad', cantidad: 16, unidadesPorUnidad: 1 }))
  })

  it('en Unidad solo se aceptan múltiplos del pack; sin pack, cualquier cantidad', () => {
    const f = { ventaMinimaUnidades: 8 }
    expect([8, 16, 24].every((c) => cantidadValida('Unidad', c, f))).toBe(true)
    expect([12, 4, 0, null].some((c) => cantidadValida('Unidad', c, f))).toBe(false)
    expect(cantidadValida('Unidad', 5, { bultoContenido: 12 })).toBe(true)
    expect(cantidadValida('Bulto', 1.5, f)).toBe(false)
    expect(pasoDeCantidad('Unidad', f)).toBe(8)
    expect(pasoDeCantidad('Bulto', f)).toBe(1)
  })
})

describe('totalCompra: la misma cuenta que el servidor (TotalesCompra, como se persiste) — MA-07, X10', () => {
  it('redondea el total a 2 decimales alejándose del cero, como lo guarda la base (fixture de TotalesCompraTests)', () => {
    // 24 × 33,337 = 800,088 bruto; con 7,5 % queda 740,0814; + 150,50 de gastos = 890,5814 → 890,58.
    expect(totalCompra([linea({ cantidad: 24, costoUnitario: 33.337 })], 7.5, 150.5)).toBe(890.58)
  })
  it('el descuento no corre un centavo por la coma flotante: 10,10 con 5 % es 9,595 → 9,60', () => {
    expect(totalCompra([linea({ cantidad: 1, costoUnitario: 10.1 })], 5, 0)).toBe(9.6)
  })
  it('suma las líneas exactas antes de descontar y deja afuera las que no tienen costo', () => {
    const lineas = [linea({ cantidad: 3, costoUnitario: 0.1 }), linea({ cantidad: 3, costoUnitario: 0.2 }), linea({ costoUnitario: null })]
    expect(totalCompra(lineas, 0, 0)).toBe(0.9)
  })
  it('rounds once at the end, gastos included, and a non-finite number gives NaN instead of crashing the screen', () => {
    expect(totalCompra([linea({ costoUnitario: 10.004 })], 0, 0.001)).toBe(10.01)
    expect(totalCompra([linea({ costoUnitario: Number.NaN })], 0, 0)).toBeNaN()
    expect(totalCompra([linea({})], 0, Number.POSITIVE_INFINITY)).toBeNaN()
  })
})

describe('resumenDeBultos', () => {
  it('cuenta los bultos y deja aparte las unidades sueltas', () => {
    expect(resumenDeBultos([])).toBe('0 bultos')
    expect(resumenDeBultos([linea({ cantidad: 1, unidad: 'Bulto', unidadesPorUnidad: 12 })])).toBe('1 bulto')
    expect(resumenDeBultos([linea({ cantidad: 2, unidad: 'Bulto', unidadesPorUnidad: 12 }), linea({ cantidad: 1, unidad: 'Bulto', unidadesPorUnidad: 6 })])).toBe('3 bultos')
    expect(resumenDeBultos([linea({ cantidad: 2, unidad: 'Bulto', unidadesPorUnidad: 12 }), linea({ cantidad: 24 })])).toBe('2 bultos + 24 u')
  })
})
