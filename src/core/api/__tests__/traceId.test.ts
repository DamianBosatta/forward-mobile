/**
 * TZ-05 (auditoría 10, parte mobile): el `ApiError` conserva el `traceId` del servidor (el del cuerpo o el de la
 * cabecera `X-Correlation-ID`) y el error que va a Sentry lleva el mismo `traceId` como tag. Solo lee un campo:
 * ni el contrato ni los códigos de error cambian.
 */
import * as Sentry from '@sentry/react-native'
import { api, ApiError, leerError } from '@/core/api/client'

jest.mock('@/core/query/persistConfig', () => ({ mmkvPersister: { removeClient: jest.fn() } }))
jest.mock('@sentry/react-native', () => ({ withScope: jest.fn() }))
const mockLogError = jest.fn()
jest.mock('@/src/core/utils/logger', () => ({
  logger: { info: jest.fn(), warn: jest.fn(), error: (...a: unknown[]) => mockLogError(...a) },
}))

const mockFetch = jest.fn()
const responder = (status: number, body: unknown, cabeceras: Record<string, string> = {}) =>
  mockFetch.mockResolvedValueOnce({
    ok: status >= 200 && status < 300,
    status,
    json: () => Promise.resolve(body),
    headers: { get: (nombre: string) => cabeceras[nombre.toLowerCase()] ?? null },
  })
const fallo = (p: Promise<unknown>) => p.then(() => { throw new Error('no falló') }, (e: unknown) => e as ApiError)

/** `Sentry.withScope` de prueba: corre el callback con un scope que anota los tags que se le ponen. */
let tags: Record<string, string> = {}
let tagsAlReportar: Record<string, string> | null = null
beforeEach(() => {
  mockFetch.mockReset()
  mockLogError.mockReset()
  global.fetch = mockFetch as unknown as typeof fetch
  tags = {}
  tagsAlReportar = null
  mockLogError.mockImplementation(() => { tagsAlReportar = { ...tags } })
  ;(Sentry.withScope as jest.Mock).mockImplementation((cb: (s: { setTag: (k: string, v: string) => void }) => void) =>
    cb({ setTag: (k, v) => { tags[k] = v } }),
  )
})

describe('leerError: el traceId', () => {
  it('lo toma del cuerpo (ProblemDetails y sobre viejo)', () => {
    expect(leerError({ detail: 'x', traceId: 'abc-123' }, 500).traceId).toBe('abc-123')
    expect(leerError({ message: 'x', traceId: 'abc-123', succeeded: false }, 409).traceId).toBe('abc-123')
  })

  it('si el cuerpo no lo trae, lo toma de la cabecera X-Correlation-ID', () => {
    expect(leerError({ detail: 'x' }, 500, 'cab-9').traceId).toBe('cab-9')
    expect(leerError('no es json', 502, 'cab-9').traceId).toBe('cab-9')
  })

  it('sin ninguno de los dos queda vacío, y un valor raro no entra (solo [A-Za-z0-9._-], hasta 64)', () => {
    expect(leerError({}, 500).traceId).toBeUndefined()
    expect(leerError({ traceId: 'con espacios y <tags>' }, 500).traceId).toBeUndefined()
    expect(leerError({ traceId: 'a'.repeat(65) }, 500).traceId).toBeUndefined()
    expect(leerError({}, 500, 'x y').traceId).toBeUndefined()
  })

  it('el resto del error sigue igual', () => {
    const e = leerError({ detail: 'No existe', codigo: 'ClaveIdempotenciaConOtroCuerpo', traceId: 't1', data: { a: 1 } }, 404)
    expect(e).toBeInstanceOf(ApiError)
    expect(e).toMatchObject({ status: 404, message: 'No existe', codigo: 'ClaveIdempotenciaConOtroCuerpo', data: { a: 1 }, traceId: 't1' })
  })
})

describe('un pedido que falla', () => {
  it('el ApiError que llega a la pantalla trae el traceId del cuerpo', async () => {
    responder(500, { detail: 'boom', traceId: 'corr-42' })
    const e = await fallo(api.get('/x'))
    expect(e.traceId).toBe('corr-42')
  })

  it('o el de la cabecera X-Correlation-ID cuando el cuerpo no es un sobre', async () => {
    responder(502, 'Bad gateway', { 'x-correlation-id': 'corr-77' })
    const e = await fallo(api.get('/x'))
    expect(e.traceId).toBe('corr-77')
  })

  it('el error que se reporta (5xx) lleva el traceId como tag de Sentry, el mismo que ve la pantalla', async () => {
    responder(500, { detail: 'boom', traceId: 'corr-42' })
    const e = await fallo(api.get('/x'))
    expect(mockLogError).toHaveBeenCalledTimes(1)
    expect(tagsAlReportar).toEqual({ traceId: e.traceId })
  })

  it('sin traceId no se pone ningún tag', async () => {
    responder(500, { detail: 'boom' })
    await fallo(api.get('/x'))
    expect(mockLogError).toHaveBeenCalledTimes(1)
    expect(tagsAlReportar).toEqual({})
  })
})
