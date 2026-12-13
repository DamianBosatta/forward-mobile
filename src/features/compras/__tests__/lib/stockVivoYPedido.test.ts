import { parchearCatalogoDeCompra } from '../../lib/stockVivoCompra'
import { nombreArchivoPedido, sePuedeCompartirElPedido, urlPedidoCompra } from '../../lib/pedidoPdf'

const pagina = (ids: string[]) => ({ items: ids.map((id) => ({ id, disponible: 5, puedeVenderse: true })) as never[] })

describe('parchearCatalogoDeCompra', () => {
  it('cambia el disponible del producto avisado en cualquier página', () => {
    const datos = { pages: [pagina(['a']), pagina(['b'])], pageParams: [0, 1] }
    const r = parchearCatalogoDeCompra(datos as never, [{ productoId: 'b', estado: 'Normal', disponible: 0 }] as never)
    expect((r.pages[1].items as never[])[0]).toMatchObject({ id: 'b', disponible: 0, puedeVenderse: false })
    expect(r.pages[0]).toBe(datos.pages[0])
  })
  it('sin productos cargados afectados devuelve el mismo objeto', () => {
    const datos = { pages: [pagina(['a'])], pageParams: [0] }
    expect(parchearCatalogoDeCompra(datos as never, [{ productoId: 'x', estado: 'Normal', disponible: 1 }] as never)).toBe(datos)
  })
})

describe('nota de pedido de la compra', () => {
  it('arma la URL del pedido en PDF', () => {
    expect(urlPedidoCompra('abc')).toMatch(/\/api\/v1\/Compras\/abc\/pedido\?formato=Pdf$/)
    expect(nombreArchivoPedido({ id: 'abc', numero: 12 })).toMatch(/\.pdf$/)
  })
  it.each([
    ['NotaPedido', false, true],
    ['Confirmado', false, true],
    ['Entregado', false, true],
    ['Cancelado', false, false],
    ['Confirmado', true, false],
  ])('estado %s eliminada=%s: se ofrece=%s', (estado, eliminada, esperado) => {
    expect(sePuedeCompartirElPedido({ estado, eliminada })).toBe(esperado)
  })
})
