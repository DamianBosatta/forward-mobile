import { api, ApiError, attemptRefresh, configureApiClient, tokenFresco } from '@/core/api/client'
import { esFallaDeRed, esTiempoAgotado, mensajeDeError } from '@/core/api/errores'

jest.mock('@/core/query/persistConfig', () => ({ mmkvPersister: { removeClient: jest.fn() } }))
const mockLogError = jest.fn()
jest.mock('@/src/core/utils/logger', () => ({
  logger: { info: jest.fn(), warn: jest.fn(), error: (...a: unknown[]) => mockLogError(...a) },
}))

const mockFetch = jest.fn()
const responder = (status: number, body: unknown) =>
  mockFetch.mockResolvedValueOnce({ ok: status >= 200 && status < 300, status, json: () => Promise.resolve(body) })
const fallo = (p: Promise<unknown>) => p.then(() => { throw new Error('no falló') }, (e: unknown) => e as ApiError)

beforeEach(() => {
  mockFetch.mockReset()
  global.fetch = mockFetch as unknown as typeof fetch
})

// Sobre de error del servidor (Response<T>): ventas/409 con clave de idempotencia ya usada y otro cuerpo.
const SOBRE_409 = {
  statusCode: 409, succeeded: false, message: 'Esta clave de idempotencia ya se usó para grabar otro pedido.',
  traceId: 't1', errors: [], codigo: 'ClaveIdempotenciaConOtroCuerpo', data: { ventaId: 'v9', version: 3, message: 'x' },
}

describe('ApiError: código y datos del sobre', () => {
  it('un 409 HTTP con sobre trae el código estable y la venta de data', async () => {
    responder(409, SOBRE_409)
    const e = await fallo(api.post('/api/v1/Ventas', {}))
    expect(e).toBeInstanceOf(ApiError)
    expect(e.status).toBe(409)
    expect(e.codigo).toBe('ClaveIdempotenciaConOtroCuerpo')
    expect(e.data).toEqual({ ventaId: 'v9', version: 3, message: 'x' })
  })

  it('un sobre succeeded:false con HTTP 200 también trae código y datos', async () => {
    responder(200, SOBRE_409)
    const e = await fallo(api.post('/api/v1/Ventas', {}))
    expect(e.status).toBe(409)
    expect(e.codigo).toBe('ClaveIdempotenciaConOtroCuerpo')
    expect(e.data).toEqual({ ventaId: 'v9', version: 3, message: 'x' })
  })

  it('sin código en el sobre (o sin sobre) quedan vacíos y el resto sigue igual', async () => {
    responder(409, { statusCode: 409, succeeded: false, message: 'La clave ya existe.', errors: ['detalle'] })
    const e = await fallo(api.post('/api/v1/Ventas', {}))
    expect(e).toMatchObject({ status: 409, message: 'La clave ya existe.', errors: ['detalle'] })
    expect(e.codigo).toBeUndefined()
    expect(e.data).toBeUndefined()
    responder(500, 'no es json de sobre')
    const e2 = await fallo(api.get('/x'))
    expect(e2).toMatchObject({ status: 500, codigo: undefined, data: undefined })
  })

  it('tras un 401, el reintento con el token renovado que falla también trae código y datos', async () => {
    let token = 'viejo'
    configureApiClient({
      getToken: () => token, getRefreshToken: () => 'r1',
      onTokensRefreshed: (t) => { token = t.accessToken }, onUnauthorized: jest.fn(),
    })
    responder(401, {})
    responder(200, { access_token: 'nuevo', refresh_token: 'r2' })
    responder(409, SOBRE_409)
    const e = await fallo(api.post('/api/v1/Ventas', {}))
    expect(mockFetch).toHaveBeenCalledTimes(3)
    expect(e).toMatchObject({ status: 409, codigo: 'ClaveIdempotenciaConOtroCuerpo', data: { ventaId: 'v9', version: 3, message: 'x' } })
  })
})

describe('renovación del token con varios 401 a la vez (COD-02)', () => {
  it('tres pedidos que reciben 401 a la vez piden un solo refresh y cada uno se reintenta una vez con el token nuevo', async () => {
    let token = 'viejo'
    const onUnauthorized = jest.fn()
    configureApiClient({
      getToken: () => token, getRefreshToken: () => 'r1',
      onTokensRefreshed: (t) => { token = t.accessToken }, onUnauthorized,
    })
    const visto: Record<string, string[]> = {}
    mockFetch.mockImplementation(async (url: string, init: RequestInit = {}) => {
      const auth = new Headers(init.headers).get('Authorization') ?? ''
      if (url.endsWith('/connect/token')) {
        await Promise.resolve()
        return { ok: true, status: 200, json: () => Promise.resolve({ access_token: 'nuevo', refresh_token: 'r2' }) }
      }
      ;(visto[url] ??= []).push(auth)
      const ok = auth === 'Bearer nuevo'
      return { ok, status: ok ? 200 : 401, json: () => Promise.resolve(ok ? { succeeded: true, data: url.replace(/^https?:\/\/[^/]+/, '') } : {}) }
    })

    const r = await Promise.all([api.get('/api/v1/A'), api.get('/api/v1/B'), api.get('/api/v1/C')])

    expect(r).toEqual(['/api/v1/A', '/api/v1/B', '/api/v1/C'])
    const refrescos = mockFetch.mock.calls.filter(([u]) => String(u).endsWith('/connect/token'))
    expect(refrescos).toHaveLength(1)
    for (const url of Object.keys(visto)) expect(visto[url]).toEqual(['Bearer viejo', 'Bearer nuevo'])
    expect(Object.keys(visto)).toHaveLength(3)
    expect(onUnauthorized).not.toHaveBeenCalled()
  })
})

describe('el refresh con rechazo del servidor (MR-07)', () => {
  const sesion = () => {
    const onUnauthorized = jest.fn()
    configureApiClient({ getToken: () => 't', getRefreshToken: () => 'r1', onTokensRefreshed: jest.fn(), onUnauthorized })
    return onUnauthorized
  }

  it.each([400, 401, 403])('un %i (refresh token inválido o vencido) cierra la sesión', async (status) => {
    const onUnauthorized = sesion()
    responder(status, {})
    expect(await attemptRefresh()).toBe(false)
    expect(onUnauthorized).toHaveBeenCalledTimes(1)
  })

  it.each([408, 429, 500, 503])('un %i es transitorio: mantiene la sesión', async (status) => {
    const onUnauthorized = sesion()
    responder(status, {})
    expect(await attemptRefresh()).toBe(false)
    expect(onUnauthorized).not.toHaveBeenCalled()
  })
})

// Sobre de éxito con un campo al lado de `data` (forward-system #868: el cobro informa su cuenta).
const SOBRE_COBRO = { statusCode: 200, succeeded: true, message: 'Pago registrado', errors: null, data: 'p1', tipoCuenta: 'Tst' }

describe('postConSobre: data y el sobre completo en una sola llamada', () => {
  it('devuelve data y los campos del sobre que van al lado de data', async () => {
    responder(200, SOBRE_COBRO)
    const r = await api.postConSobre<string, { tipoCuenta?: string }>('/api/v1/Finanzas/pagos/multilinea', { monto: 1 })
    expect(mockFetch).toHaveBeenCalledTimes(1)
    expect(r.data).toBe('p1')
    expect(r.sobre?.tipoCuenta).toBe('Tst')
  })

  it('api.post sigue devolviendo solo data', async () => {
    responder(200, SOBRE_COBRO)
    expect(await api.post('/api/v1/Finanzas/pagos/multilinea', { monto: 1 })).toBe('p1')
  })

  it('sin sobre (JSON crudo o 204) devuelve lo que llegó y sobre null', async () => {
    responder(200, { id: 'x' })
    expect(await api.postConSobre('/x', {})).toEqual({ data: { id: 'x' }, sobre: null })
    responder(204, undefined)
    expect(await api.postConSobre('/x', {})).toEqual({ data: undefined, sobre: null })
  })

  it('un sobre succeeded:false con HTTP 200 lanza ApiError con el código y los datos del sobre', async () => {
    responder(200, SOBRE_409)
    const e = await fallo(api.postConSobre('/api/v1/Ventas', {}))
    expect(e).toBeInstanceOf(ApiError)
    expect(e).toMatchObject({ status: 409, codigo: 'ClaveIdempotenciaConOtroCuerpo', data: { ventaId: 'v9', version: 3, message: 'x' } })
  })

  it('un sobre de error sigue lanzando ApiError con su motivo', async () => {
    responder(409, { statusCode: 409, succeeded: false, message: 'Conflicto de concurrencia al actualizar el saldo.', errors: [] })
    const e = await fallo(api.postConSobre('/api/v1/Finanzas/pagos/multilinea', {}))
    expect(e).toMatchObject({ status: 409, message: 'Conflicto de concurrencia al actualizar el saldo.' })
  })

  it('tras un 401 y el token renovado, el reintento también devuelve el sobre', async () => {
    configureApiClient({ getToken: () => 't', getRefreshToken: () => 'r1', onTokensRefreshed: jest.fn(), onUnauthorized: jest.fn() })
    responder(401, {})
    responder(200, { access_token: 'nuevo', refresh_token: 'r2' })
    responder(200, SOBRE_COBRO)
    const r = await api.postConSobre<string, { tipoCuenta?: string }>('/api/v1/Pagos', {})
    expect(mockFetch).toHaveBeenCalledTimes(3)
    expect(r).toMatchObject({ data: 'p1', sobre: { tipoCuenta: 'Tst' } })
  })
})

describe('estados esperados: no se registran como error', () => {
  beforeEach(() => mockLogError.mockClear())

  it('un 404 que el llamador espera (servidor sin el endpoint) lanza igual ApiError pero no va al registro de errores', async () => {
    responder(404, {})
    const e = await fallo(api.get('/api/v1/Inicio/resumen', { estadosEsperados: [404] }))
    expect(e).toBeInstanceOf(ApiError)
    expect(e.status).toBe(404)
    expect(mockLogError).not.toHaveBeenCalled()
    expect(mockFetch.mock.calls[0][1]).not.toHaveProperty('estadosEsperados')
  })

  it('sin declararlo, el mismo 404 se registra como error; y otro estado aunque se declare el 404, también', async () => {
    responder(404, {})
    await fallo(api.get('/api/v1/Inicio/resumen'))
    responder(500, {})
    await fallo(api.get('/api/v1/Inicio/resumen', { estadosEsperados: [404] }))
    expect(mockLogError).toHaveBeenCalledTimes(2)
  })
})

describe('plazo por request', () => {
  /** Un fetch que responde a los `ms` y se corta si se aborta la señal. */
  const fetchLento = (ms: number) => (_url: string, init: RequestInit = {}) =>
    new Promise((resolve, reject) => {
      const t = setTimeout(() => resolve({ ok: true, status: 200, json: () => Promise.resolve({ succeeded: true, data: 'x' }) }), ms)
      init.signal?.addEventListener('abort', () => {
        clearTimeout(t)
        reject(Object.assign(new Error('Aborted'), { name: 'AbortError' }))
      })
    })
  beforeEach(() => jest.useFakeTimers())
  afterEach(() => jest.useRealTimers())

  it('MR-05: a read (api.get) is cut at 10 s, and one that answers before that arrives', async () => {
    mockFetch.mockImplementationOnce(fetchLento(9_000))
    const llega = api.get<string>('/api/v1/Rapido')
    await jest.advanceTimersByTimeAsync(9_000)
    expect(await llega).toBe('x')

    mockFetch.mockImplementationOnce(fetchLento(60_000))
    const enCurso = fallo(api.get('/api/v1/Lento'))
    await jest.advanceTimersByTimeAsync(10_000)
    expect(await enCurso).toMatchObject({ name: 'AbortError' })
  })

  it('MR-05: a read with its own plazoMs keeps it instead of the 10 s', async () => {
    mockFetch.mockImplementationOnce(fetchLento(20_000))
    const llega = api.get<string>('/api/v1/Lento', { plazoMs: 30_000 })
    await jest.advanceTimersByTimeAsync(20_000)
    expect(await llega).toBe('x')
  })

  it('MR-05: an upload (FormData body) waits 60 s without asking for it, and is cut once they pass', async () => {
    mockFetch.mockImplementationOnce(fetchLento(30_000))
    const llega = api.post<string>('/api/v1/Media/upload-comprobante', new FormData())
    await jest.advanceTimersByTimeAsync(30_000)
    expect(await llega).toBe('x')

    mockFetch.mockImplementationOnce(fetchLento(120_000))
    const seCorta = fallo(api.post('/api/v1/Media/upload-comprobante', new FormData()))
    await jest.advanceTimersByTimeAsync(60_000)
    expect(await seCorta).toMatchObject({ name: 'AbortError' })
  })

  it('a POST without its own deadline is still cut at 15 s (the default every existing caller keeps)', async () => {
    mockFetch.mockImplementationOnce(fetchLento(60_000))
    const enCurso = fallo(api.post('/api/v1/Lento', { a: 1 }))
    await jest.advanceTimersByTimeAsync(15_000)
    expect(await enCurso).toMatchObject({ name: 'AbortError' })
  })

  it('MR-05: a POST with plazoMs waits that long (a photo upload with poor signal), and is cut once it passes', async () => {
    mockFetch.mockImplementationOnce(fetchLento(30_000))
    const llega = api.post<string>('/api/v1/Media/upload-entrega', { a: 1 }, { plazoMs: 60_000 })
    await jest.advanceTimersByTimeAsync(30_000)
    expect(await llega).toBe('x')

    mockFetch.mockImplementationOnce(fetchLento(120_000))
    const seCorta = fallo(api.post('/api/v1/Media/upload-entrega', { a: 1 }, { plazoMs: 60_000 }))
    await jest.advanceTimersByTimeAsync(60_000)
    expect(await seCorta).toMatchObject({ name: 'AbortError' })
  })

  it('la señal del llamador también corta el request (RED-04): no la pisa el plazo propio', async () => {
    mockFetch.mockImplementationOnce(fetchLento(60_000))
    const pantalla = new AbortController()
    const enCurso = fallo(api.get('/api/v1/Lento', { signal: pantalla.signal }))
    await jest.advanceTimersByTimeAsync(1_000)
    pantalla.abort()
    await jest.advanceTimersByTimeAsync(0)
    expect(await enCurso).toMatchObject({ name: 'AbortError' })
  })

  it('con la señal del llamador puesta y sin abortarla, el plazo propio sigue cortando a los 10 s', async () => {
    mockFetch.mockImplementationOnce(fetchLento(60_000))
    const pantalla = new AbortController()
    const enCurso = fallo(api.get('/api/v1/Lento', { signal: pantalla.signal }))
    await jest.advanceTimersByTimeAsync(10_000)
    expect(await enCurso).toMatchObject({ name: 'AbortError' })
    expect(pantalla.signal.aborted).toBe(false)
  })

  it('una señal ya abortada corta el request sin esperar el plazo', async () => {
    // Like the real fetch: a signal that is already aborted rejects at once.
    mockFetch.mockImplementationOnce((_u: string, init: RequestInit = {}) =>
      init.signal?.aborted ? Promise.reject(Object.assign(new Error('Aborted'), { name: 'AbortError' })) : fetchLento(60_000)(_u, init))
    const pantalla = new AbortController()
    pantalla.abort()
    const enCurso = fallo(api.get('/api/v1/Lento', { signal: pantalla.signal }))
    await jest.advanceTimersByTimeAsync(0)
    expect(await enCurso).toMatchObject({ name: 'AbortError' })
  })
})

// ── tokenFresco: el hub de stock pide un token vigente en cada (re)conexión ──
describe('tokenFresco (token vigente para el hub de stock)', () => {
  const jwtConExp = (expSeg: number) => {
    const b64 = (o: object) => Buffer.from(JSON.stringify(o)).toString('base64url')
    return `${b64({ alg: 'none' })}.${b64({ exp: expSeg })}.firma`
  }
  const ahoraSeg = () => Math.floor(Date.now() / 1000)
  const refrescos = () => mockFetch.mock.calls.filter(([u]) => String(u).endsWith('/connect/token'))
  const configurar = (inicial: string, rt: string | null = 'r1') => {
    const estado = { token: inicial }
    configureApiClient({
      getToken: () => estado.token, getRefreshToken: () => rt,
      onTokensRefreshed: (t) => { estado.token = t.accessToken }, onUnauthorized: jest.fn(),
    })
    return estado
  }
  const refreshOk = (nuevo: string) => mockFetch.mockImplementation(async () => {
    await Promise.resolve()
    return { ok: true, status: 200, json: () => Promise.resolve({ access_token: nuevo, refresh_token: 'r2' }) }
  })

  it('con el token vencido o a punto de vencer renueva una vez y devuelve el nuevo', async () => {
    const nuevo = jwtConExp(ahoraSeg() + 3600)
    configurar(jwtConExp(ahoraSeg() + 30))
    refreshOk(nuevo)
    expect(await tokenFresco()).toBe(nuevo)
    expect(refrescos()).toHaveLength(1)
  })

  it('con el token vigente no renueva y devuelve el actual', async () => {
    const vigente = jwtConExp(ahoraSeg() + 3600)
    configurar(vigente)
    expect(await tokenFresco()).toBe(vigente)
    expect(mockFetch).not.toHaveBeenCalled()
  })

  it('si la renovación falla no rechaza: devuelve el token actual', async () => {
    const vencido = jwtConExp(ahoraSeg() - 10)
    configurar(vencido)
    mockFetch.mockRejectedValue(new Error('sin red'))
    await expect(tokenFresco()).resolves.toBe(vencido)
  })

  it('con un token ilegible o sin sesión no renueva ni rechaza', async () => {
    configurar('no-es-un-jwt')
    expect(await tokenFresco()).toBe('no-es-un-jwt')
    configurar(null as unknown as string)
    expect(await tokenFresco()).toBe('')
    expect(mockFetch).not.toHaveBeenCalled()
  })

  it('el hub y un 401 de HTTP a la vez piden un solo refresh', async () => {
    const nuevo = jwtConExp(ahoraSeg() + 3600)
    const estado = configurar(jwtConExp(ahoraSeg() - 5))
    mockFetch.mockImplementation(async (url: string, init: RequestInit = {}) => {
      if (url.endsWith('/connect/token')) {
        await Promise.resolve()
        return { ok: true, status: 200, json: () => Promise.resolve({ access_token: nuevo, refresh_token: 'r2' }) }
      }
      const ok = new Headers(init.headers).get('Authorization') === `Bearer ${nuevo}`
      return { ok, status: ok ? 200 : 401, json: () => Promise.resolve(ok ? { succeeded: true, data: 'x' } : {}) }
    })
    const [t] = await Promise.all([tokenFresco(), api.get('/api/v1/A')])
    expect(t).toBe(nuevo)
    expect(estado.token).toBe(nuevo)
    expect(refrescos()).toHaveLength(1)
  })
})

/**
 * MR-06 (audit 10): a refresh that could not happen (no network, timeout, server down) keeps the session AND tells the
 * caller what really happened, instead of a 401 "Sesión expirada". A refresh the server rejects still ends the session.
 */
describe('un 401 cuya renovación no se pudo hacer no se muestra como "Sesión expirada" (MR-06)', () => {
  const sesion = () => {
    const onUnauthorized = jest.fn()
    const onTokensRefreshed = jest.fn()
    configureApiClient({ getToken: () => 't', getRefreshToken: () => 'r1', onTokensRefreshed, onUnauthorized })
    return { onUnauthorized, onTokensRefreshed }
  }

  it('sin red durante la renovación: llega el error de red original y la sesión sigue', async () => {
    const { onUnauthorized, onTokensRefreshed } = sesion()
    const sinRed = new TypeError('Network request failed')
    responder(401, {})
    mockFetch.mockRejectedValueOnce(sinRed)
    const e = await fallo(api.get('/api/v1/Ventas'))
    expect(e).toBe(sinRed)
    expect(esFallaDeRed(e)).toBe(true)
    expect(mensajeDeError(e)).toMatch(/^Sin conexión/)
    expect(onUnauthorized).not.toHaveBeenCalled()
    expect(onTokensRefreshed).not.toHaveBeenCalled()
    expect(mockFetch).toHaveBeenCalledTimes(2)
  })

  it('un plazo agotado durante la renovación llega como plazo agotado, no como sesión expirada', async () => {
    const { onUnauthorized } = sesion()
    const plazo = Object.assign(new Error('Aborted'), { name: 'AbortError' })
    responder(401, {})
    mockFetch.mockRejectedValueOnce(plazo)
    const e = await fallo(api.get('/api/v1/Ventas'))
    expect(esTiempoAgotado(e)).toBe(true)
    expect(onUnauthorized).not.toHaveBeenCalled()
  })

  it('un 503 durante la renovación llega como servidor caído (503), no como 401, y la sesión sigue', async () => {
    const { onUnauthorized } = sesion()
    responder(401, {})
    responder(503, {})
    const e = await fallo(api.get('/api/v1/Ventas'))
    expect(e).toBeInstanceOf(ApiError)
    expect(e.status).toBe(503)
    expect(e.message).not.toMatch(/Sesión expirada/)
    expect(onUnauthorized).not.toHaveBeenCalled()
  })

  it('la renovación rechazada (400 invalid_grant) sigue siendo "Sesión expirada" y cierra la sesión', async () => {
    const { onUnauthorized } = sesion()
    responder(401, {})
    responder(400, { error: 'invalid_grant' })
    const e = await fallo(api.get('/api/v1/Ventas'))
    expect(e).toBeInstanceOf(ApiError)
    expect(e.status).toBe(401)
    expect(e.message).toBe('Sesión expirada')
    expect(onUnauthorized).toHaveBeenCalledTimes(1)
  })

  it('sin refresh token guardado sigue siendo "Sesión expirada" y cierra la sesión', async () => {
    const onUnauthorized = jest.fn()
    configureApiClient({ getToken: () => 't', getRefreshToken: () => null, onTokensRefreshed: jest.fn(), onUnauthorized })
    responder(401, {})
    const e = await fallo(api.get('/api/v1/Ventas'))
    expect(e.status).toBe(401)
    expect(onUnauthorized).toHaveBeenCalledTimes(1)
  })

  it('attemptRefresh sigue devolviendo false sin red (lo usan tokenFresco y el hub)', async () => {
    const { onUnauthorized } = sesion()
    mockFetch.mockRejectedValueOnce(new TypeError('Network request failed'))
    expect(await attemptRefresh()).toBe(false)
    expect(onUnauthorized).not.toHaveBeenCalled()
  })
})
