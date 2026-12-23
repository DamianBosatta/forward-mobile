import { AppState } from 'react-native'
import { api, ApiError, configureApiClient, descargarConAuth, fetchWithTimeout, observarLecturas } from '../client'
import { esFallaDeRed, esTiempoAgotado } from '../errores'
import {
  abortados, dejarCorrer, instalarRed, pedidosPorFetch, pedidosPorXhr, seguir, type PedidoFalso, type RespuestaFalsa,
} from '../__testing__/pantallaApagada'

jest.mock('@/core/query/persistConfig', () => ({ mmkvPersister: { removeClient: jest.fn() } }))
jest.mock('@/src/core/utils/logger', () => ({ logger: { info: jest.fn(), warn: jest.fn(), error: jest.fn() } }))

/** Con la pantalla apagada: ningún reloj de JS corre, nadie los avanza en todo el archivo. */
const pantalla = AppState as unknown as { currentState: string }
let servidor: (p: PedidoFalso) => RespuestaFalsa
let token = 'viejo'
let refresh = 'r1'
const alCerrarSesion = jest.fn()

beforeEach(() => {
  jest.useFakeTimers()
  pantalla.currentState = 'background'
  servidor = () => ({ status: 200, cuerpo: { succeeded: true, data: 'x' } })
  instalarRed((p) => servidor(p))
  token = 'viejo'
  refresh = 'r1'
  alCerrarSesion.mockClear()
  configureApiClient({
    getToken: () => token, getRefreshToken: () => refresh,
    onTokensRefreshed: (t) => { token = t.accessToken; refresh = t.refreshToken }, onUnauthorized: alCerrarSesion,
  })
})
afterEach(() => { jest.useRealTimers(); pantalla.currentState = 'active' })

const conRenovacion = (p: PedidoFalso): RespuestaFalsa => {
  if (p.url.endsWith('/connect/token')) return { status: 200, cuerpo: { access_token: 'nuevo', refresh_token: 'r2' } }
  return p.encabezados.authorization === 'Bearer nuevo' ? { status: 200, cuerpo: { succeeded: true, data: 'x' } } : { status: 401 }
}

describe('en segundo plano, sin relojes de JS', () => {
  it('un pedido JSON llega a quien lo pidió, con sus encabezados y el plazo nativo de 15 s', async () => {
    const r = seguir(api.post('/api/v1/X', { a: 1 }))
    await dejarCorrer()
    expect(r).toEqual({ fin: 'bien', valor: 'x' })
    expect(pedidosPorXhr).toEqual([{
      metodo: 'POST', url: expect.stringMatching(/\/api\/v1\/X$/), cuerpo: '{"a":1}', plazoMs: 15_000,
      encabezados: expect.objectContaining({
        'content-type': 'application/json', authorization: 'Bearer viejo', 'x-correlation-id': expect.stringMatching(/^mobile-/),
      }),
    }])
    expect(pedidosPorFetch).toEqual([])
    expect(jest.getTimerCount()).toBe(0)
  })

  it('la respuesta trae estado, encabezados y cuerpo', async () => {
    servidor = () => ({ status: 418, cuerpo: { a: 1 } })
    const r = seguir(fetchWithTimeout('https://x/a'))
    await dejarCorrer()
    expect(r.valor).toBeInstanceOf(Response)
    expect(r.valor).toMatchObject({ status: 418, ok: false })
    expect(r.valor!.headers.get('X-Correlation-ID')).toBe('a:b')
    expect(await r.valor!.json()).toEqual({ a: 1 })
  })

  it.each([204, 205, 304])('un %s, que no admite cuerpo, también termina', async (status) => {
    servidor = () => ({ status })
    const r = seguir(fetchWithTimeout('https://x/a'))
    await dejarCorrer()
    expect(r.valor?.status).toBe(status)
  })

  it('una respuesta que no se puede armar falla en vez de quedar esperando', async () => {
    servidor = () => ({ status: 0 })
    const r = seguir(fetchWithTimeout('https://x/a'))
    await dejarCorrer()
    expect(r.fin).toBe('mal')
    expect(esFallaDeRed(r.error)).toBe(true)
  })

  it('un error del servidor se lee igual que siempre', async () => {
    servidor = () => ({ status: 409, cuerpo: { succeeded: false, message: 'Ya está cerrada.', errors: ['detalle'], traceId: 't1' } })
    const r = seguir(api.post('/api/v1/X', {}))
    await dejarCorrer()
    expect(r.error).toBeInstanceOf(ApiError)
    expect(r.error).toMatchObject({ status: 409, message: 'Ya está cerrada.', errors: ['detalle'], traceId: 't1' })
  })

  it('tras un 401 renueva el token y reintenta', async () => {
    servidor = conRenovacion
    const r = seguir(api.get('/api/v1/X'))
    await dejarCorrer()
    expect(r).toEqual({ fin: 'bien', valor: 'x' })
    expect(pedidosPorXhr.map((p) => p.url.replace(/^https?:\/\/[^/]+/, ''))).toEqual(['/api/v1/X', '/connect/token', '/api/v1/X'])
    expect(pedidosPorXhr[1].encabezados['content-type']).toBe('application/x-www-form-urlencoded')
    expect(pedidosPorXhr[1].cuerpo).toContain('refresh_token=r1')
    expect(pedidosPorXhr.map((p) => p.plazoMs)).toEqual([15_000, 15_000, 15_000])
    expect(alCerrarSesion).not.toHaveBeenCalled()
  })

  it.each(['plazo', 'plazoAndroid'] as const)('el plazo vencido (%s) da el AbortError de siempre', async (fin) => {
    servidor = () => fin
    const r = seguir(api.get('/api/v1/X'))
    await dejarCorrer()
    expect(r.fin).toBe('mal')
    expect(esTiempoAgotado(r.error)).toBe(true)
  })

  it('sin red da el TypeError de siempre', async () => {
    servidor = () => 'sinRed'
    const r = seguir(api.get('/api/v1/X'))
    await dejarCorrer()
    expect(r.fin).toBe('mal')
    expect(esFallaDeRed(r.error)).toBe(true)
  })

  it('la señal de quien llama lo corta, y una ya cortada ni sale', async () => {
    servidor = () => null
    const corte = new AbortController()
    const r = seguir(api.get('/api/v1/X', { signal: corte.signal }))
    await dejarCorrer()
    expect(r.fin).toBe('pendiente')
    corte.abort()
    await dejarCorrer()
    expect(r.error).toMatchObject({ name: 'AbortError' })
    expect(abortados.cuantos).toBe(1)
    const otra = seguir(api.get('/api/v1/X', { signal: corte.signal }))
    await dejarCorrer()
    expect(otra.error).toMatchObject({ name: 'AbortError' })
    expect(pedidosPorXhr).toHaveLength(1)
  })

  it('quien mira las lecturas se entera de cómo terminó cada una', async () => {
    const terminar = jest.fn()
    const soltar = observarLecturas(() => terminar)
    seguir(api.get('/api/v1/X'))
    await dejarCorrer()
    servidor = () => 'sinRed'
    seguir(api.get('/api/v1/X'))
    await dejarCorrer()
    servidor = () => null
    const corte = new AbortController()
    seguir(api.get('/api/v1/X', { signal: corte.signal }))
    corte.abort()
    await dejarCorrer()
    soltar()
    expect(terminar.mock.calls).toEqual([['respondio'], ['sinRespuesta'], ['cancelada']])
  })
})

describe('lo que sigue por fetch', () => {
  it('en primer plano, un pedido JSON', async () => {
    pantalla.currentState = 'active'
    seguir(api.get('/api/v1/X'))
    await dejarCorrer()
    expect(pedidosPorFetch).toHaveLength(1)
    expect(pedidosPorXhr).toEqual([])
  })

  it('en segundo plano, una descarga y una foto; la renovación que piden no', async () => {
    servidor = (p) => (p.url.endsWith('/connect/token') ? conRenovacion(p) : { status: 401 })
    seguir(descargarConAuth('https://x/api/v1/pdf'))
    await dejarCorrer()
    seguir(api.post('/api/v1/Media', new FormData()))
    await dejarCorrer()
    expect(pedidosPorFetch.map((p) => p.url)).toEqual(['https://x/api/v1/pdf', expect.stringMatching(/Media$/)])
    expect(pedidosPorXhr).toEqual([])
    await jest.advanceTimersByTimeAsync(0)
    await dejarCorrer()
    // Una renovación por cada uno: el segundo pidió después de que terminara la del primero.
    expect(pedidosPorXhr.map((p) => p.url)).toEqual(Array(2).fill(expect.stringMatching(/connect\/token$/)))
  })
})

it('con `sinReloj` va sin relojes también en primer plano, y la renovación de ese pedido', async () => {
  pantalla.currentState = 'active'
  servidor = conRenovacion
  const r = seguir(api.get('/api/v1/X', { sinReloj: true }))
  await dejarCorrer()
  expect(r).toEqual({ fin: 'bien', valor: 'x' })
  expect(pedidosPorXhr).toHaveLength(3)
  expect(pedidosPorFetch).toEqual([])
})
