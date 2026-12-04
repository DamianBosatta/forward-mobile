import { subtotalDe, totalCompra, type LineaCompra } from '@/features/compras/lib/lineaCompra'

/**
 * MA-09 (auditoría 10): el total de una compra sale con la cuenta del servidor (`TotalesCompra`: sumas exactas y el
 * redondeo a 2 decimales una sola vez, al final, con el medio hacia afuera del cero), no con `number` a secas.
 * Vive acá porque la carpeta de tests de compras no está en la superficie de esta unidad.
 */
const linea = (p: Partial<LineaCompra>): LineaCompra => ({
  productoId: 'p',
  nombre: 'P',
  cantidad: 1,
  unidad: 'Unidad',
  unidadesPorUnidad: 1,
  costoUnitario: 10,
  ...p,
})

describe('subtotalDe redondea a dos decimales como el servidor', () => {
  it('1,005 sube a 1,01 y 2,675 a 2,68', () => {
    expect(subtotalDe(linea({ costoUnitario: 1.005 }))).toBe(1.01)
    expect(subtotalDe(linea({ costoUnitario: 2.675 }))).toBe(2.68)
  })

  it('multiplica las unidades del bulto por el costo', () => {
    expect(subtotalDe(linea({ cantidad: 20, unidad: 'Bulto', unidadesPorUnidad: 12, costoUnitario: 1.25 }))).toBe(300)
  })

  it('sin costo no hay subtotal', () => {
    expect(subtotalDe(linea({ costoUnitario: null }))).toBeNull()
  })
})

describe('totalCompra', () => {
  it('10,10 con 5 % de descuento es 9,60 (el servidor cobra 9,595 redondeado), no 9,594999…', () => {
    expect(totalCompra([linea({ costoUnitario: 10.1 })], 5, 0)).toBe(9.6)
  })

  it('suma las líneas y los gastos sin ruido de coma flotante: 0,1 + 0,2 es 0,3', () => {
    expect(totalCompra([linea({ costoUnitario: 0.1 })], 0, 0.2)).toBe(0.3)
  })

  it('redondea una sola vez, al final: dos líneas de 1,004 suman 2,008 y dan 2,01', () => {
    expect(totalCompra([linea({ costoUnitario: 1.004 }), linea({ costoUnitario: 1.004 })], 0, 0)).toBe(2.01)
  })

  it('una línea sin costo no suma; sin líneas el total son los gastos', () => {
    expect(totalCompra([linea({ costoUnitario: null }), linea({ cantidad: 2, costoUnitario: 5 })], 10, 1)).toBe(10)
    expect(totalCompra([], 0, 1234.5)).toBe(1234.5)
  })

  it('un dato que no es número (campo a medio escribir) da NaN, no una excepción', () => {
    expect(totalCompra([linea({ costoUnitario: 1 })], 0, Number.NaN)).toBeNaN()
    expect(totalCompra([linea({ cantidad: Number.NaN })], 0, 0)).toBeNaN()
    expect(subtotalDe(linea({ costoUnitario: Number.NaN }))).toBeNaN()
  })

  it('el descuento es sobre las unidades del bulto', () => {
    expect(totalCompra([linea({ cantidad: 3, unidad: 'Bulto', unidadesPorUnidad: 12, costoUnitario: 2 })], 25, 0)).toBe(54)
  })
})
