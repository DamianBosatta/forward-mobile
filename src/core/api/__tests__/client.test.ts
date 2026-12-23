import '@/core/api/__testing__/xhrPorFetch'
import { api, ApiError, attemptRefresh, configureApiClient, fetchWithTimeout, observarLecturas, sondearSenal, tokenFresco } from '@/core/api/client'

jest.mock('@/core/query/persistConfig', () => ({ mmkvPersister: { removeClient: jest.fn() } }))
const mockLogError = jest.fn()
const mockLogWarn = jest.fn()
jest.mock('@/src/core/utils/logger', () => ({
  logger: { info: jest.fn(), warn: (...a: unknown[]) => mockLogWarn(...a), error: (...a: unknown[]) => mockLogError(...a) },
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

  it('tres 401 a la vez con la sesión vencida piden un solo refresh y la cierran una sola vez', async () => {
    const onUnauthorized = jest.fn()
    configureApiClient({ getToken: () => 'viejo', getRefreshToken: () => 'r1', onTokensRefreshed: jest.fn(), onUnauthorized })
    mockFetch.mockImplementation(async (url: string) => {
      await Promise.resolve()
      return url.endsWith('/connect/token')
        ? { ok: false, status: 400, json: () => Promise.resolve({ error: 'invalid_grant' }) }
        : { ok: false, status: 401, json: () => Promise.resolve({}) }
    })

    const r = await Promise.allSettled([api.get('/api/v1/A'), api.get('/api/v1/B'), api.get('/api/v1/C')])

    expect(r.map((x) => (x as PromiseRejectedResult).reason.status)).toEqual([401, 401, 401])
    expect(mockFetch.mock.calls.filter(([u]) => String(u).endsWith('/connect/token'))).toHaveLength(1)
    expect(onUnauthorized).toHaveBeenCalledTimes(1)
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

  // Quien cierra la sesión decide con esto si el permiso de la huella ya no sirve: manda `error`, nunca el estado ni el texto.
  it.each<[string, number, () => Promise<unknown>, boolean]>([
    ['400 invalid_grant', 400, async () => ({ error: 'invalid_grant' }), true],
    ['400 invalid_request', 400, async () => ({ error: 'invalid_request' }), false],
    ['400 con invalid_grant solo en el texto', 400, async () => ({ error: 'invalid_request', error_description: 'invalid_grant' }), false],
    ['403 de un proxy', 403, async () => { throw new SyntaxError('Unexpected token <') }, false],
    ['404 de un proxy', 404, async () => ({}), false],
    ['400 con el cuerpo vacío', 400, async () => null, false],
  ])('%s cierra la sesión y avisa si fue invalid_grant', async (_caso, status, json, invalidGrant) => {
    const onUnauthorized = sesion()
    mockFetch.mockResolvedValueOnce({ ok: false, status, json })
    expect(await attemptRefresh()).toBe(false)
    expect(onUnauthorized).toHaveBeenCalledTimes(1)
    expect(onUnauthorized).toHaveBeenCalledWith({ invalidGrant })
  })

  it('sin refresh token cierra la sesión sin respuesta del servidor: no es invalid_grant', async () => {
    const onUnauthorized = jest.fn()
    configureApiClient({ getToken: () => 't', getRefreshToken: () => null, onTokensRefreshed: jest.fn(), onUnauthorized })
    expect(await attemptRefresh()).toBe(false)
    expect(mockFetch).not.toHaveBeenCalled()
    expect(onUnauthorized).toHaveBeenCalledWith({ invalidGrant: false })
  })

  it.each([408, 429, 500, 503])('un %i es transitorio: mantiene la sesión', async (status) => {
    const onUnauthorized = sesion()
    responder(status, {})
    expect(await attemptRefresh()).toBe(false)
    expect(onUnauthorized).not.toHaveBeenCalled()
  })

  // MS-04: una sesión vencida es normal; a Sentry (logger.error) solo van los 5xx y los errores de red.
  it.each([400, 401, 403, 408, 429])('un %i se registra como aviso, no como error', async (status) => {
    sesion()
    mockLogError.mockClear()
    mockLogWarn.mockClear()
    responder(status, {})
    await attemptRefresh()
    expect(mockLogError).not.toHaveBeenCalled()
    expect(mockLogWarn).toHaveBeenCalledWith('Refresh token failed:', status)
  })

  it.each([500, 503])('un %i se registra como error', async (status) => {
    sesion()
    mockLogError.mockClear()
    responder(status, {})
    await attemptRefresh()
    expect(mockLogError).toHaveBeenCalledWith('Refresh token failed:', status)
  })

  it('un error de red se registra como error y no cierra la sesión', async () => {
    const onUnauthorized = sesion()
    mockLogError.mockClear()
    mockFetch.mockRejectedValueOnce(new Error('Network request failed'))
    expect(await attemptRefresh()).toBe(false)
    expect(mockLogError).toHaveBeenCalledWith('Network error during token refresh (session preserved):', expect.any(Error))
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

  it('un request JSON (api) se corta a los 15 s', async () => {
    mockFetch.mockImplementationOnce(fetchLento(60_000))
    const enCurso = fallo(api.get('/api/v1/Lento'))
    await jest.advanceTimersByTimeAsync(15_000)
    expect(await enCurso).toMatchObject({ name: 'AbortError' })
  })

  it.each(['post', 'put', 'patch', 'delete'] as const)('S3: con la señal vigilada, un %s se corta a los 15 s, ni antes ni después, y nadie lo mira', async (metodo) => {
    const oyente = jest.fn(() => jest.fn())
    const soltar = observarLecturas(oyente)
    mockFetch.mockImplementationOnce(fetchLento(60_000))
    let corte: unknown = null
    void fallo(api[metodo]('/api/v1/Ventas', { total: 1 })).then((e) => { corte = e })
    await jest.advanceTimersByTimeAsync(14_900)
    expect(corte).toBeNull()
    await jest.advanceTimersByTimeAsync(100)
    expect(corte).toMatchObject({ name: 'AbortError' })
    expect(mockFetch).toHaveBeenCalledTimes(1)
    expect(oyente).not.toHaveBeenCalled()
    soltar()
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

  it('con la señal del llamador puesta y sin abortarla, el plazo propio sigue cortando a los 15 s', async () => {
    mockFetch.mockImplementationOnce(fetchLento(60_000))
    const pantalla = new AbortController()
    const enCurso = fallo(api.get('/api/v1/Lento', { signal: pantalla.signal }))
    await jest.advanceTimersByTimeAsync(15_000)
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

// TZ-01: el teléfono manda un id de correlación por pedido y conserva el `traceId` que el servidor devuelve, para que
// soporte pueda buscar el pedido que falló en Seq y Tempo.
describe('TZ-01: id de correlación', () => {
  const encabezadosDe = (llamada: number) => new Headers((mockFetch.mock.calls[llamada][1] as RequestInit).headers)

  it('cada pedido manda X-Correlation-ID, y dos pedidos mandan ids distintos', async () => {
    responder(200, { ok: 1 })
    responder(200, { ok: 2 })
    await api.get('/a')
    await api.get('/b')
    const a = encabezadosDe(0).get('X-Correlation-ID')
    const b = encabezadosDe(1).get('X-Correlation-ID')
    expect(a).toMatch(/^[A-Za-z0-9-]{8,128}$/)
    expect(b).toMatch(/^[A-Za-z0-9-]{8,128}$/)
    expect(a).not.toBe(b)
  })

  it('un id puesto a mano por quien llama no se pisa', async () => {
    responder(200, {})
    await api.get('/a', { headers: { 'X-Correlation-ID': 'mio-123' } })
    expect(encabezadosDe(0).get('X-Correlation-ID')).toBe('mio-123')
  })

  it('el reintento tras renovar el token conserva el mismo id (es el mismo pedido)', async () => {
    let token = 'viejo'
    configureApiClient({ getToken: () => token, getRefreshToken: () => 'r1', onTokensRefreshed: (t) => { token = t.accessToken }, onUnauthorized: jest.fn() })
    responder(401, {})
    responder(200, { accessToken: 'nuevo', refreshToken: 'r2' })
    responder(200, { ok: true })
    await api.get('/a')
    const pedidos = mockFetch.mock.calls.filter(([url]) => String(url).endsWith('/a'))
    expect(pedidos).toHaveLength(2)
    const ids = pedidos.map(([, o]) => new Headers((o as RequestInit).headers).get('X-Correlation-ID'))
    expect(ids[0]).toBeTruthy()
    expect(ids[1]).toBe(ids[0])
  })

  it('el ApiError guarda el traceId del cuerpo (ProblemDetails y sobre)', async () => {
    responder(500, { codigo: 'ErrorInterno', traceId: 'traza-del-servidor' })
    expect((await fallo(api.get('/x'))).traceId).toBe('traza-del-servidor')
    responder(200, SOBRE_409)
    expect((await fallo(api.post('/api/v1/Ventas', {}))).traceId).toBe('t1')
  })

  it('si el cuerpo no trae traceId, el error conserva el id que mandó el teléfono', async () => {
    responder(502, 'no es json')
    const e = await fallo(api.get('/x'))
    expect(e.traceId).toBe(encabezadosDe(0).get('X-Correlation-ID'))
  })

  it('el error que se registra lleva el id para buscarlo', async () => {
    mockLogError.mockClear()
    responder(500, { traceId: 'traza-9' })
    await fallo(api.get('/x'))
    expect(JSON.stringify(mockLogError.mock.calls)).toContain('traza-9')
  })
})

describe('observarLecturas: solo mira las lecturas con el plazo de siempre', () => {
  const alEmpezar = jest.fn()
  const alTerminar = jest.fn()
  let soltar: () => void
  beforeEach(() => {
    alEmpezar.mockClear()
    alTerminar.mockClear()
    soltar = observarLecturas(() => { alEmpezar(); return alTerminar })
  })
  afterEach(() => soltar())

  it('un GET avisa que empezó y cómo terminó', async () => {
    responder(200, { succeeded: true, data: 1 })
    await api.get('/api/v1/Stock')
    expect(alEmpezar).toHaveBeenCalledTimes(1)
    expect(alTerminar).toHaveBeenCalledWith('respondio')
    mockFetch.mockRejectedValueOnce(new TypeError('Network request failed'))
    await fallo(api.get('/api/v1/Stock'))
    expect(alTerminar).toHaveBeenLastCalledWith('sinRespuesta')
  })

  it('un error del servidor es una respuesta; una pantalla que se va la cancela', async () => {
    responder(500, {})
    await fallo(api.get('/api/v1/Stock'))
    expect(alTerminar).toHaveBeenLastCalledWith('respondio')
    const corte = new AbortController()
    corte.abort()
    mockFetch.mockRejectedValueOnce(Object.assign(new Error('Aborted'), { name: 'AbortError' }))
    await fallo(fetchWithTimeout('https://x/api/v1/Stock', { signal: corte.signal }))
    expect(alTerminar).toHaveBeenLastCalledWith('cancelada')
  })

  it.each(['post', 'put', 'patch', 'delete'] as const)('S3: un %s no pasa por el observador y sale igual que sin él', async (metodo) => {
    const enviar = async () => {
      responder(200, { succeeded: true, data: 1 })
      if (metodo === 'delete') await api.delete('/api/v1/Ventas/1')
      else await api[metodo]('/api/v1/Ventas', { total: 10 }, { headers: { 'X-Idempotency-Key': 'k1' } })
      const [url, init] = mockFetch.mock.calls.at(-1) as [string, RequestInit]
      const { 'X-Correlation-ID': _id, ...headers } = init.headers as Record<string, string>
      return { url, metodo: init.method, cuerpo: init.body, headers }
    }
    const conObservador = await enviar()
    expect(alEmpezar).not.toHaveBeenCalled()
    soltar()
    expect(await enviar()).toEqual(conObservador)
    expect(mockFetch).toHaveBeenCalledTimes(2)
  })

  it('ni la descarga larga ni el sondeo se observan', async () => {
    responder(200, {})
    await fetchWithTimeout('https://x/api/v1/pdf', {}, 120_000)
    responder(502, {})
    expect(await sondearSenal(2_000)).toBe(true)
    mockFetch.mockRejectedValueOnce(new TypeError('Network request failed'))
    expect(await sondearSenal(2_000)).toBe(false)
    expect(alEmpezar).not.toHaveBeenCalled()
  })
})
