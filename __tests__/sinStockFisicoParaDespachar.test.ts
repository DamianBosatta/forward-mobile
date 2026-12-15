/**
 * S15: crear un viaje o agregar una parada sin stock físico responde 409 `SinStockFisicoParaDespachar`.
 * La app tiene que mostrar el mensaje del servidor, no el genérico del 409 ("el dato fue modificado por otro usuario").
 */
import { leerError } from '@/core/api/client'

const MENSAJE = 'No hay stock físico suficiente en el depósito. Cargá el ingreso o ajustá el stock, o reducí la cantidad del pedido.'

describe('409 SinStockFisicoParaDespachar', () => {
  it('muestra el mensaje del servidor y no el genérico del 409', () => {
    const e = leerError({ codigo: 'SinStockFisicoParaDespachar', detail: MENSAJE, status: 409 }, 409)
    expect(e.status).toBe(409)
    expect(e.message).toBe(MENSAJE)
    expect(e.message).not.toMatch(/modificado por otro usuario/)
  })

  it('con el sobre viejo (message) también muestra el del servidor', () => {
    expect(leerError({ codigo: 'SinStockFisicoParaDespachar', message: MENSAJE }, 409).message).toBe(MENSAJE)
  })
})
