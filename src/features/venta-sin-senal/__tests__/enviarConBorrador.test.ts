import { api, ApiError } from '@/core/api/client'
import { useAuthStore } from '@/core/auth/store/auth.store'
import type { AltaVenta } from '@/features/venta-nueva/lib/payload'
import { borradorPendiente, cambiarEstado, colaPudoVenderBorrador, encolarVenta, leerCola, type EstadoEnCola } from '../lib/cola'
import { enviarPendientes } from '../lib/enviar'

const mockDisco = new Map<string, string>()
jest.mock('@/core/utils/storage', () => ({
  storage: {
    set: (k: string, v: string) => mockDisco.set(k, v),
    getString: (k: string) => mockDisco.get(k),
    remove: (k: string) => mockDisco.delete(k),
  },
  zustandStorage: { setItem: () => undefined, getItem: () => null, removeItem: () => undefined },
}))
jest.mock('@/core/api/client', () => ({
  ...jest.requireActual('@/core/api/client'),
  api: { get: jest.fn(), post: jest.fn(), put: jest.fn() },
  API_URL: '',
}))
const post = api.post as jest.Mock
const get = api.get as jest.Mock

/** S2 (auditoría 12): la venta de la cola dice de qué borrador salió, y el servidor lo cierra al grabarla. */
let seq = 0
/** Se encola como la deja la pantalla: ya intentada, con su borrador. `enElAlta: false` es la que guardó una versión anterior. */
function encolar({ enElAlta = true } = {}) {
  const alta: AltaVenta = {
    clienteId: 'c1', depositoId: 'd1', tipoOperacion: 2, metodoEntrega: 1, entregaInmediata: false, descuentoGeneral: 0,
    items: [{ productoId: 'p1', cantidad: 6, descuentoPorcentaje: 0 }], claveIdempotencia: `mobile-b${++seq}`,
    ...(enElAlta ? { borradorId: 'B7' } : {}),
  }
  return encolarVenta('u1', {
    alta, cliente: { direccion: 'Alem 3669' }, visto: { total: 600, precios: { p1: 100 } }, yaSeIntento: true,
    borradorId: 'b7', borradorConocido: { version: 2 } as never,
  })
}
const altas = () => post.mock.calls.filter(([u]) => u === '/api/v1/Ventas').map(([, c]) => c as AltaVenta)
const contesta = (r: () => unknown) => post.mockImplementation(async (url: string) => {
  if (url === '/api/v1/Ventas') return r()
  throw new Error(`POST inesperado ${url}`)
})
const MENSAJE = 'Este borrador ya se convirtió en la venta A00419. Revisala antes de cargar otra igual.'
const convertido = (data?: object) => () => { throw new ApiError(409, MENSAJE, undefined, 'BorradorYaConvertido', data) }
const estado = () => leerCola('u1')[0].estado

beforeEach(() => {
  mockDisco.clear()
  jest.clearAllMocks()
  useAuthStore.setState({ user: { id: 'u1', username: 'u1', roles: [], permissions: [] } as never })
  get.mockResolvedValue({ venta: { id: 'v1', codigoPedido: 'A00419', numeroPedido: 419, estado: 2, version: 1 } })
})

it('la manda con su borrador; recién grabada, el servidor ya lo cerró y no queda nada por descartar', async () => {
  contesta(() => ({ ventaId: 'v1', version: 1, message: 'Venta creada', estado: 2 }))
  encolar()
  await expect(enviarPendientes('u1')).resolves.toBe('completa')
  expect(altas()[0].borradorId).toBe('B7')
  expect(estado()).toMatchObject({ tipo: 'enviada', ventaId: 'v1' })
  expect(borradorPendiente(leerCola('u1')[0])).toBeUndefined()
})

it.each([
  ['la de una versión anterior, sin el borrador en el alta', false, 'Venta creada'],
  ['la que ya había grabado un intento anterior', true, 'La venta ya había sido creada con esta clave de idempotencia (operación repetida).'],
])('%s: el borrador sigue pendiente de descartar', async (_caso, enElAlta, message) => {
  contesta(() => ({ ventaId: 'v1', version: 1, message, estado: 2 }))
  encolar({ enElAlta })
  await enviarPendientes('u1')
  expect('borradorId' in altas()[0]).toBe(enElAlta)
  expect(borradorPendiente(leerCola('u1')[0])).toBe('b7')
})

it('el borrador ya era otra venta: queda para revisar con cuál es, y no se vuelve a mandar', async () => {
  contesta(convertido({ ventaId: 'v9', version: 3, message: 'x' }))
  encolar()
  await expect(enviarPendientes('u1')).resolves.toBe('completa')
  expect(estado()).toEqual({ tipo: 'revisar', mensaje: `${MENSAJE} Lo que cargaste acá no se mandó.`, ventaId: 'v9' })
  await expect(enviarPendientes('u1')).resolves.toBe('vacia')
  expect(altas()).toHaveLength(1)
})

it('el borrador ya era otra venta y no dice cuál: también queda a la vista', async () => {
  contesta(convertido())
  encolar()
  await enviarPendientes('u1')
  expect(estado()).toEqual({ tipo: 'revisar', mensaje: `${MENSAJE} Lo que cargaste acá no se mandó.`, ventaId: null })
})

it.each<[string, EstadoEnCola, boolean]>([
  ['enviada', { tipo: 'enviada', ventaId: 'v1', codigo: null, estado: null }, true],
  ['con el alta en camino', { tipo: 'esperando', fase: { paso: 'altaEnviada' }, intentos: 1 }, true],
  ['detenida por el tope con el alta en camino', { tipo: 'revisar', mensaje: 'x', fase: { paso: 'altaEnviada' } }, true],
  ['ya era otra venta', { tipo: 'revisar', mensaje: 'x', ventaId: null }, true],
  ['rechazada por el servidor', { tipo: 'revisar', mensaje: 'x' }, false],
  ['sin mandar todavía', { tipo: 'esperando', fase: { paso: 'nueva' }, intentos: 0 }, false],
  ['pasada a Borradores', { tipo: 'enBorradores', ventaId: 'b9', totalServidor: null }, false],
])('¿la cola pudo vender ese borrador? %s', (_caso, e, pudo) => {
  const v = encolar()
  cambiarEstado('u1', v.clave, e)
  expect(colaPudoVenderBorrador(leerCola('u1'), 'b7')).toBe(pudo)
  expect(colaPudoVenderBorrador(leerCola('u1'), 'otro')).toBe(false)
})
