import { condicionBreve, etiquetaDeSaldoDelProveedor } from '../lib/proveedor'

describe('condicionBreve: cómo se le paga al proveedor, en pocas palabras', () => {
  it.each([
    [{ tipo: 'Contado' as const }, 'Contado'],
    [{ tipo: 'DiasDesdeFactura' as const, dias: 30 }, '30 días de factura'],
    [{ tipo: 'DiasDesdeEntrega' as const, dias: 15 }, '15 días de entrega'],
    [{ tipo: 'DiaFijoDelMes' as const, diaDelMes: 10 }, 'el día 10 de cada mes'],
  ])('%j -> %s', (cp, texto) => {
    expect(condicionBreve(cp)).toBe(texto)
  })

  it('sin condición cargada no inventa un contado: devuelve null', () => {
    expect(condicionBreve(undefined)).toBeNull()
    expect(condicionBreve({})).toBeNull()
  })
})

describe('etiquetaDeSaldoDelProveedor: los textos de la fila y la ficha no cambian', () => {
  it.each([
    [100, 'Le debemos', 100],
    [-100, 'A favor', 100],
    [0, 'Al día', 0],
  ])('%d -> %s', (saldo, etiqueta, monto) => {
    expect(etiquetaDeSaldoDelProveedor(saldo)).toEqual({ etiqueta, monto })
  })
})
