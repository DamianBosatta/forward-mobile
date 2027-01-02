import type { VentaActionResponseDto } from '@/libs/api-client/types'
import { yaExistia } from '../lib/ventaExistente'

const r = (x: object) => ({ ventaId: 'v1', version: 1, message: 'Pedido creado.', ...x }) as VentaActionResponseDto

describe('yaExistia: la venta es de un intento anterior', () => {
  it.each([
    ['la marca del servidor, aunque cambie el texto', { repetida: true, message: 'Listo.' }, true],
    ['el texto, de un servidor que no manda la marca', { message: 'La venta ya había sido creada con esta clave de idempotencia (operación repetida).' }, true],
    ['recién grabada', { repetida: false }, false],
    ['recién grabada, sin la marca', {}, false],
  ])('%s', (_n, respuesta, esperado) => expect(yaExistia(r(respuesta))).toBe(esperado))
})
