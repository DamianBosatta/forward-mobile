import type { TokenResponse, UserProfile } from '@/libs/api-client/types'
import { logger } from '@/src/core/utils/logger'
import AsyncStorage from '@react-native-async-storage/async-storage'
import { mmkvPersister } from '@/core/query/persistConfig'
import { CATALOGO_DE_ERRORES, type CodigoError } from '@/libs/api-client/generated/codigos-error'
import { numeroDeSesion } from '@/core/auth/lib/numeroDeSesion'
import { ponerEncabezadoDepositoDeSesion } from './depositoSesion'
import { pedirSinReloj, vaSinReloj, type OpcionesDeTransporte } from './pedidoSinReloj'

// ─────────────────────────────────────────────────────────────────────────────
// API Client Base
// Maneja JWT, refresh automático en 401, timeout, y sanitización de errores
// ─────────────────────────────────────────────────────────────────────────────

export const ENV_PROD = 'https://api.forward-gestion.com.ar'
// The old dev server (api-dev, port 8443) no longer exists: a URL saved for it, or a local .env that
// still points to it, falls back to production.
const ENV_DEV_RETIRADO = 'https://api-dev.forward-gestion.com.ar:8443'
// Local docker API. From the Android emulator, 10.0.2.2 maps to the host machine's localhost.
export const ENV_LOCAL = 'http://10.0.2.2:5000'
const STORAGE_KEY = 'forward_api_url'

/** Single source of truth para la URL del API (live binding mutable) */
const ENV_DEL_BUILD = process.env.EXPO_PUBLIC_API_URL
export let API_URL = ENV_DEL_BUILD && ENV_DEL_BUILD !== ENV_DEV_RETIRADO ? ENV_DEL_BUILD : ENV_PROD

export async function loadSavedApiUrl(): Promise<string> {
  try {
    // SEG-05: only a dev build shows the server selector, so only a dev build reads the choice back. A release
    // installed over a dev client (same package) drops whatever server that client had saved.
    if (!__DEV__) {
      await AsyncStorage.removeItem(STORAGE_KEY)
      return API_URL
    }
    const saved = await AsyncStorage.getItem(STORAGE_KEY)
    if (saved && saved !== ENV_DEV_RETIRADO) {
      API_URL = saved
      logger.info(`Loaded API_URL from storage: ${API_URL}`)
    } else {
      logger.info(`No saved API_URL, defaulting to: ${API_URL}`)
    }
  } catch (err) {
    logger.error('Failed to load saved API URL:', err)
  }
  return API_URL
}

export async function setApiUrl(url: string): Promise<void> {
  try {
    const changed = url !== API_URL
    API_URL = url
    await AsyncStorage.setItem(STORAGE_KEY, url)
    logger.info(`Saved and updated API_URL: ${API_URL}`)
    // When the API environment changes, the persisted react-query cache holds
    // data from the previous backend (different DB). Wipe it so the app refetches
    // everything from the new API instead of showing stale data (e.g. old roles).
    if (changed) {
      await mmkvPersister.removeClient()
      logger.info('Cleared persisted query cache after API_URL change')
    }
  } catch (err) {
    logger.error('Failed to save API URL:', err)
  }
}


/** Timeout por request (15s) — previene hang attacks y conexiones zombies */
const REQUEST_TIMEOUT_MS = 15_000

/** Plazo de una descarga de archivo (PDF / Excel): en React Native el fetch responde recién con el cuerpo entero, así que el plazo cubre la descarga. Igual que la web (`TIEMPO_LIMITE_ARCHIVOS_MS`). */
export const DESCARGA_TIMEOUT_MS = 120_000

/** Encabezado que el backend lee (`CorrelationIdMiddleware`, hasta 128 caracteres) y devuelve como `traceId`. */
const ENCABEZADO_CORRELACION = 'X-Correlation-ID'

/** Un id por pedido (TZ-01): `mobile-<hora en base 36>-<azar>`, solo letras, números y guiones. */
function nuevoIdDeCorrelacion(): string {
  const azar = Array.from({ length: 3 }, () => Math.floor(Math.random() * 36 ** 4).toString(36).padStart(4, '0')).join('')
  return `mobile-${Date.now().toString(36)}-${azar}`
}

class ApiError extends Error {
  constructor(
    public status: number,
    public message: string,
    public errors?: string[],
    /**
     * Código estable del catálogo de errores del servidor (`codigo` del ProblemDetails), p. ej. `ClaveIdempotenciaConOtroCuerpo`.
     * Es lo que decide qué hace una pantalla; el texto puede cambiar. `Desconocido`: el servidor mandó un código que este
     * build no conoce; vacío: el error no trae código.
     */
    public codigo?: CodigoError | 'Desconocido',
    /** `data` del sobre de error: lo que el servidor adjunta al rechazo (p. ej. la venta ya grabada en un 409). */
    public data?: unknown,
    /**
     * Id de correlación del pedido (TZ-01): el `traceId` que devolvió el servidor o, si no vino en el cuerpo, el
     * `X-Correlation-ID` que mandó el teléfono. Con él se encuentra el pedido en la traza del backend.
     */
    public traceId?: string,
  ) {
    super(message)
    this.name = 'ApiError'
  }
}

// ── Token management ─────────────────────────────────────────────────────────

/**
 * Por qué se cierra la sesión. `invalidGrant`: el servidor contestó `invalid_grant`, o sea que el refresh token (y el
 * permiso de huella del que nació la sesión) ya no sirve. En falso, nadie lo dijo: otro error, un proxy, un cuerpo que
 * no se pudo leer, o no había refresh token que mandar.
 */
export interface RechazoDelRefresh {
  invalidGrant: boolean
}

let _getToken: () => string | null = () => null
let _getRefreshToken: () => string | null = () => null
let _onTokensRefreshed: ((tokens: { accessToken: string; refreshToken: string }) => void) | null = null
let _onUnauthorized: ((rechazo: RechazoDelRefresh) => void) | null = null

/** El token de acceso vigente (el mismo que usan las requests): lo lee el hub de stock en cada (re)conexión. */
export const tokenActual = (): string | null => _getToken()

// Quienes quieren enterarse de un refresh exitoso (el hub de stock reabre su conexión con el token nuevo).
const _alRenovarToken = new Set<() => void>()

/** Avisa después de cada refresh exitoso del token. Devuelve la baja. */
export function alRenovarToken(oyente: () => void): () => void {
  _alRenovarToken.add(oyente)
  return () => { _alRenovarToken.delete(oyente) }
}

// Mutex para prevenir refresh concurrentes: el refresh en curso, el refresh token que mandó y su sesión.
let _refreshEnCurso: { refreshToken: string; sesion: number; promesa: Promise<boolean> } | null = null

export function configureApiClient(options: {
  getToken: () => string | null
  getRefreshToken: () => string | null
  onTokensRefreshed: (tokens: { accessToken: string; refreshToken: string }) => void
  onUnauthorized: (rechazo: RechazoDelRefresh) => void
}) {
  _getToken = options.getToken
  _getRefreshToken = options.getRefreshToken
  _onTokensRefreshed = options.onTokensRefreshed
  _onUnauthorized = options.onUnauthorized
}

/** Si alguien ya conectó el cliente a una sesión en este proceso. */
export const clienteConfigurado = (): boolean => _onTokensRefreshed !== null

// ── Refresh Token Flow ───────────────────────────────────────────────────────

/** 4xx = el refresh token ya no sirve; 408 (timeout) y 429 (límite de pedidos) son transitorios: no cierran sesión. */
export const esRechazoDefinitivoDelRefresh = (status: number): boolean =>
  status >= 400 && status < 500 && status !== 408 && status !== 429

/**
 * Renueva el token. Va siempre sin relojes de JS ({@link OpcionesDeTransporte}): puede salir con la pantalla prendida y
 * contestarse con ella apagada, y mientras no termina lo esperan todos los pedidos de la sesión.
 */
export async function attemptRefresh(): Promise<boolean> {
  const refreshToken = _getRefreshToken?.()
  const sesion = numeroDeSesion()
  // Si ya hay un refresh en curso de esta misma sesión, esperar su resultado (mutex)
  if (_refreshEnCurso?.refreshToken === refreshToken && _refreshEnCurso?.sesion === sesion) return _refreshEnCurso.promesa

  if (!refreshToken) {
    logger.warn('No refresh token available, redirecting to login')
    _onUnauthorized?.({ invalidGrant: false })
    return false
  }

  logger.info('Attempting to refresh token...')
  // Asked right before each effect, after the last `await`: the person may have signed out, or someone else signed in.
  const esDeOtraSesion = () => {
    const ajena = numeroDeSesion() !== sesion || _getRefreshToken() !== refreshToken
    if (ajena) logger.info('Late refresh answer of a closed session: ignored')
    return ajena
  }
  const promesa = (async () => {
    try {
      const body = new URLSearchParams({
        grant_type: 'refresh_token',
        refresh_token: refreshToken,
        client_id: 'forward_mobile',
        // Debe incluir offline_access (mismos scopes que el login) para que el
        // backend emita un refresh token rotado nuevo; sin esto el server no rota
        // y el siguiente refresh falla con invalid_grant.
        scope: 'openid profile email roles offline_access',
      }).toString()

      const response = await fetchWithTimeout(`${API_URL}/connect/token`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body,
        sinReloj: true,
      })

      if (!response.ok) {
        // MS-04: a 4xx is an expired session (normal): only 5xx goes to Sentry as an error.
        if (response.status >= 500) logger.error('Refresh token failed:', response.status)
        else logger.warn('Refresh token failed:', response.status)
        // Solo forzar re-login si el refresh token es inválido/expirado (4xx).
        // Ante errores transitorios (5xx, server caído, 408 y 429) NO deslogueamos: se
        // preserva la sesión para reintentar; un bajón momentáneo no debe echar
        // al usuario.
        if (esRechazoDefinitivoDelRefresh(response.status)) {
          const cuerpo: { error?: unknown } | null = await response.json().catch(() => null)
          if (!esDeOtraSesion()) _onUnauthorized?.({ invalidGrant: cuerpo?.error === 'invalid_grant' })
        }
        return false
      }

      const data = await response.json()
      if (esDeOtraSesion()) return false
      if (!data.refresh_token) {
        // Con offline_access el server SIEMPRE debería rotar el refresh token.
        // Si no vino uno nuevo, lo registramos en vez de ocultarlo: reusar el
        // anterior (ya redimido) hará fallar el próximo refresh.
        logger.warn('Refresh response sin refresh_token rotado — revisar offline_access')
      }
      logger.info('Token refreshed successfully')
      _onTokensRefreshed?.({
        accessToken: data.access_token,
        refreshToken: data.refresh_token ?? refreshToken,
      })
      _alRenovarToken.forEach((oyente) => {
        try { oyente() } catch (e) { logger.warn('Oyente de token renovado falló', e) }
      })
      return true
    } catch (err) {
      // Error de red/timeout → transitorio. NO desloguear; se reintenta luego.
      logger.error('Network error during token refresh (session preserved):', err)
      return false
    }
  })().finally(() => {
    // Only its own: by now the next session may have a refresh in flight.
    if (_refreshEnCurso?.promesa === promesa) _refreshEnCurso = null
  })
  _refreshEnCurso = { refreshToken, sesion, promesa }

  return promesa
}

const MARGEN_VENCIMIENTO_MS = 60_000

/** Cuándo vence un JWT (ms desde epoch), o null si no se puede leer. */
function vencimientoDe(token: string): number | null {
  try {
    const carga = token.split('.')[1]
    if (!carga || typeof atob !== 'function') return null
    const base64 = carga.replace(/-/g, '+').replace(/_/g, '/')
    const exp = (JSON.parse(atob(base64.padEnd(Math.ceil(base64.length / 4) * 4, '='))) as { exp?: unknown }).exp
    return typeof exp === 'number' ? exp * 1000 : null
  } catch {
    return null
  }
}

/**
 * Un token de acceso vigente para quien no pasa por una request HTTP (el hub de stock, en cada (re)conexión): si el actual
 * venció o vence en menos de `margenMs`, lo renueva antes por `attemptRefresh` (mismo mutex que los 401). Nunca rechaza:
 * si la renovación falla devuelve el actual y la política de reintento de quien llama sigue.
 */
export async function tokenFresco(margenMs: number = MARGEN_VENCIMIENTO_MS): Promise<string> {
  const actual = _getToken() ?? ''
  const vence = vencimientoDe(actual)
  if (vence === null || vence - Date.now() > margenMs) return actual
  try {
    await attemptRefresh()
  } catch (e) {
    logger.warn('No se pudo renovar el token para el hub', e)
  }
  return _getToken() ?? actual
}

// ── Fetch con timeout ────────────────────────────────────────────────────────

export type FinDeLectura = 'respondio' | 'sinRespuesta' | 'cancelada'
type OyenteDeLecturas = () => (fin: FinDeLectura) => void
const _oyentesDeLecturas = new Set<OyenteDeLecturas>()

/**
 * Avisa cuando empieza y cuando termina cada lectura: un GET con el plazo de siempre. Las escrituras, el login y lo que
 * trae plazo propio (descargas, versión mínima, sondeo) nunca pasan por acá. Solo mira: el pedido sale igual.
 */
export function observarLecturas(oyente: OyenteDeLecturas): () => void {
  _oyentesDeLecturas.add(oyente)
  return () => { _oyentesDeLecturas.delete(oyente) }
}

/**
 * Si el servidor contesta algo dentro del límite. Cualquier estado vale, un 502 también: lo que se mide es la señal.
 * Va a `/health` (público, sin base de datos) y sin token, así no renueva la sesión ni gasta el cupo del usuario.
 */
export function sondearSenal(limiteMs: number): Promise<boolean> {
  return fetchWithTimeout(`${API_URL}/health`, {}, limiteMs).then(() => true, () => false)
}

/** `fetch` cortado a los `timeoutMs` con un reloj de JS. */
function fetchConReloj(url: string, options: RequestInit, timeoutMs: number): Promise<Response> {
  const controller = new AbortController()
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs)

  // The caller's signal (a screen leaving) must still cancel the request: it is chained to ours by hand because
  // `AbortSignal.any` is not available in every Hermes version the app runs on.
  const delLlamador = options.signal
  const cancelar = () => controller.abort()
  if (delLlamador) {
    if (delLlamador.aborted) controller.abort()
    else delLlamador.addEventListener('abort', cancelar)
  }

  return fetch(url, { ...options, signal: controller.signal })
    .finally(() => {
      clearTimeout(timeoutId)
      delLlamador?.removeEventListener('abort', cancelar)
    })
}

/**
 * The one fetch with timeout: every request of the app (login and permissions included) goes through it. With the app in
 * the background, or when the caller asks for it (`sinReloj`), a text request takes the path that needs no JS timer.
 */
export function fetchWithTimeout(
  url: string, { sinReloj, ...options }: OpcionesDeTransporte = {}, timeoutMs: number = REQUEST_TIMEOUT_MS,
): Promise<Response> {
  const pedido = vaSinReloj({ sinReloj, body: options.body })
    ? pedirSinReloj(url, options, timeoutMs)
    : fetchConReloj(url, options, timeoutMs)

  if ((options.method ?? 'GET') === 'GET' && timeoutMs === REQUEST_TIMEOUT_MS) {
    const alTerminar = [..._oyentesDeLecturas].map((oyente) => oyente())
    const avisar = (fin: FinDeLectura) => alTerminar.forEach((terminar) => terminar(fin))
    pedido.then(() => avisar('respondio'), () => avisar(options.signal?.aborted ? 'cancelada' : 'sinRespuesta'))
  }
  return pedido
}

// ── Sanitización de errores ──────────────────────────────────────────────────

const SAFE_ERROR_MESSAGES: Record<number, string> = {
  400: 'Datos inválidos. Revisá los campos e intentá de nuevo.',
  401: 'Sesión expirada. Ingresá nuevamente.',
  403: 'No tenés permisos para esta acción.',
  404: 'El recurso solicitado no existe.',
  409: 'Conflicto: el dato fue modificado por otro usuario.',
  422: 'No se pudo procesar la solicitud.',
  429: 'Demasiados intentos. Esperá un momento.',
  500: 'Error interno del servidor. Intentá más tarde.',
  502: 'El servidor no está disponible.',
  503: 'Servicio temporalmente no disponible.',
  504: 'El servidor no está disponible.',
}

function sanitizeErrorMessage(status: number, serverMessage?: string): string {
  // Solo mostrar mensajes del servidor para errores de negocio (400-422)
  // Nunca exponer mensajes de 500+ que pueden contener stack traces
  if (status >= 400 && status < 500 && serverMessage && !serverMessage.includes('Exception')) {
    return serverMessage
  }
  return SAFE_ERROR_MESSAGES[status] ?? `Error inesperado (${status})`
}

/**
 * Unwraps a C# ApiResponse<T> envelope when the JSON has a `succeeded` field.
 * Rule: "it is a wrapper iff the JSON has a `succeeded` field."
 * - succeeded:false → throws ApiError using the envelope's statusCode (or httpStatus fallback)
 * - succeeded:true  → returns .data (or undefined when data key is absent, e.g. delete ops)
 * - no `succeeded`  → returns raw json as-is
 */
function unwrapApiResponse<T>(result: unknown, httpStatus: number): T {
  if (result && typeof result === 'object' && 'succeeded' in result) {
    const env = result as { succeeded: boolean; statusCode?: number; data?: unknown }
    if (env.succeeded === false) {
      throw leerError(result, typeof env.statusCode === 'number' ? env.statusCode : httpStatus)
    }
    return ('data' in env ? env.data : undefined) as T
  }
  return result as T
}

/** Respuesta de `api.postConSobre`: el `data` del sobre y el sobre entero (`null` si no vino sobre, o con 204). */
export interface RespuestaConSobre<T, S> {
  data: T
  sobre: S | null
}

/** Como unwrapApiResponse, pero conserva el sobre para leer los campos que van al lado de `data`. */
function unwrapConSobre<T, S>(result: unknown, httpStatus: number): RespuestaConSobre<T, S> {
  const data = unwrapApiResponse<T>(result, httpStatus)
  const esSobre = !!result && typeof result === 'object' && 'succeeded' in result
  return { data, sobre: esSobre ? (result as S) : null }
}

const esCodigoConocido = (c: string): c is CodigoError => Object.prototype.hasOwnProperty.call(CATALOGO_DE_ERRORES, c)

/** El texto del servidor tal cual vino (sin sanear): para el registro, nunca para la pantalla. */
const textoCrudo = (cuerpo: unknown): string => {
  const c = (cuerpo && typeof cuerpo === 'object' ? cuerpo : {}) as Record<string, unknown>
  return texto(c.message) ?? texto(c.detail) ?? 'Unknown error'
}

const texto = (v: unknown): string | undefined => (typeof v === 'string' && v.trim() !== '' ? v : undefined)

/**
 * `errors` del cuerpo como lista de textos. El ProblemDetails nuevo lo manda como diccionario
 * campo → mensajes (`general` para lo que no es de un campo); el sobre viejo, como lista.
 */
function mensajesDe(errors: unknown): string[] | undefined {
  const valores = Array.isArray(errors)
    ? errors
    : errors && typeof errors === 'object' ? Object.values(errors).flat() : undefined
  return valores ? valores.filter((m): m is string => typeof m === 'string' && m !== '') : undefined
}

/**
 * El único lector de cuerpos de error y el único lugar que arma un {@link ApiError}. Lee el
 * ProblemDetails de la API (`codigo`, `detail`, `errors` como diccionario), el sobre viejo (`message`,
 * `errors` como lista) y lo que venga con cualquier status. El texto se sanea según el status.
 */
export function leerError(cuerpo: unknown, status: number): ApiError {
  const c = (cuerpo && typeof cuerpo === 'object' ? cuerpo : {}) as Record<string, unknown>
  const codigo = texto(c.codigo)
  return new ApiError(
    status,
    sanitizeErrorMessage(status, texto(c.message) ?? texto(c.detail)),
    mensajesDe(c.errors),
    codigo === undefined ? undefined : esCodigoConocido(codigo) ? codigo : 'Desconocido',
    c.data ?? undefined,
    texto(c.traceId),
  )
}

// ── Core fetch con auth ──────────────────────────────────────────────────────

/** Las de fetch más un plazo propio para el request (MR-05: la subida de una foto con poca señal). */
export interface OpcionesPedido extends OpcionesDeTransporte {
  /** Cuánto se espera la respuesta antes de cortar. Sin él, los 15 s de siempre (`REQUEST_TIMEOUT_MS`). */
  plazoMs?: number
}

/** Opciones de `api.get`: las de fetch más los estados de error que el llamador espera y maneja. */
export interface OpcionesGet extends OpcionesPedido {
  /**
   * Estados que no son una falla para quien llama (p. ej. 404 de un servidor que todavía no tiene el
   * endpoint): igual lanzan ApiError, pero no se registran como error (ni van a Sentry).
   */
  estadosEsperados?: number[]
}

/**
 * The one policy for an authenticated request: try, and if it came back 401 renew the token once (shared mutex of
 * `attemptRefresh`) and try once more. If the renewal fails it throws ApiError(401). It never loops. If the session that
 * made the request was closed meanwhile it throws the same: it never goes out again with the next person's token.
 */
export async function reintentarTrasRenovar<T>(
  intento: (esReintento: boolean) => Promise<T>,
  noAutorizado: (resultado: T) => boolean,
): Promise<T> {
  const sesion = numeroDeSesion()
  const primero = await intento(false)
  if (!noAutorizado(primero)) return primero
  const refreshed = numeroDeSesion() === sesion && (await attemptRefresh())
  if (!refreshed || numeroDeSesion() !== sesion) throw new ApiError(401, 'Sesión expirada')
  return intento(true)
}

/**
 * The one place that sends an authenticated request and, on a 401, renews the token once (mutex shared with every
 * caller) and retries with it. If the renewal fails it throws ApiError(401). Returns the final response, ok or not.
 */
async function enviarConRenovacion(url: string, options: OpcionesDeTransporte, headers: Headers, timeoutMs?: number): Promise<Response> {
  // El mismo id en el reintento: es el mismo pedido (TZ-01). Uno puesto a mano por quien llama no se pisa.
  if (!headers.has(ENCABEZADO_CORRELACION)) headers.set(ENCABEZADO_CORRELACION, nuevoIdDeCorrelacion())
  return reintentarTrasRenovar(
    async (esReintento) => {
      // Reintentar con el nuevo token
      if (esReintento) headers.set('Authorization', `Bearer ${_getToken()}`)
      return fetchWithTimeout(url, { ...options, headers }, timeoutMs)
    },
    (r) => r.status === 401,
  )
}

/**
 * Authenticated download of an absolute URL (PDF / Excel for the share sheet): same Bearer token and 401 renewal as `api`
 * (timeout: {@link DESCARGA_TIMEOUT_MS}, not 15 s), but returns the raw Response (the caller reads the blob and maps the status).
 */
export async function descargarConAuth(url: string, options: RequestInit = {}): Promise<Response> {
  const headers = new Headers(options.headers)
  const token = _getToken()
  if (token) headers.set('Authorization', `Bearer ${token}`)
  // `sinReloj: false`: quien llama lee un archivo, y ese camino solo trae texto.
  return enviarConRenovacion(url, { ...options, sinReloj: false }, headers, DESCARGA_TIMEOUT_MS)
}

async function fetchWithAuth<T>(
  endpoint: string,
  { estadosEsperados, plazoMs, ...options }: OpcionesGet = {},
  leer: (json: unknown, status: number) => T = unwrapApiResponse,
): Promise<T> {
  const token = _getToken()
  const isFormData = options.body instanceof FormData

  const headers = new Headers(
    isFormData ? {} : { 'Content-Type': 'application/json' }
  )

  if (token) {
    headers.set('Authorization', `Bearer ${token}`)
  }
  // Merge manual headers (vienen del segundo argumento de api.get/post/etc)
  if (options.headers) {
    const manualHeaders = new Headers(options.headers)
    manualHeaders.forEach((value: string, key: string) => {
      // Skip Content-Type for FormData — el browser lo gestiona con el boundary
      if (isFormData && key.toLowerCase() === 'content-type') return
      headers.set(key, value)
    })
  }
  // El depósito de la sesión viaja en TODOS los pedidos (depositoSesion.ts, como la web); el servidor decide a quién
  // le achica los listados. Va después de los manuales: SIN_DEPOSITO_DE_SESION lo deja vacío.
  ponerEncabezadoDepositoDeSesion(headers)

  const url = `${API_URL}${endpoint}`;
  logger.info(`API Request: ${options.method || 'GET'} ${endpoint}`)

  const response = await enviarConRenovacion(url, options, headers, plazoMs)

    if (!response.ok) {
      let errorData: unknown = null
      try {
        errorData = await response.json()
      } catch {}
      const error = leerError(errorData, response.status)
      error.traceId ??= headers.get(ENCABEZADO_CORRELACION) ?? undefined
      if (estadosEsperados?.includes(response.status)) logger.info(`API [${response.status}] esperado ${endpoint}`)
      else logger.error(`API Error [${response.status}] ${endpoint} traceId=${error.traceId ?? '-'}:`, textoCrudo(errorData))

      throw error
    }

  // 204 No Content
  if (response.status === 204) return undefined as T

  const result = await response.json()
  try {
    return leer(result, response.status)
  } catch (e) {
    if (e instanceof ApiError) e.traceId ??= headers.get(ENCABEZADO_CORRELACION) ?? undefined
    throw e
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// HTTP helpers
// ─────────────────────────────────────────────────────────────────────────────
export const api = {
  get: <T>(endpoint: string, options: OpcionesGet = {}) =>
    fetchWithAuth<T>(endpoint, { ...options, method: 'GET' }),

  post: <T>(endpoint: string, body?: unknown, options: OpcionesPedido = {}) =>
    fetchWithAuth<T>(endpoint, {
      ...options,
      method: 'POST',
      body: body instanceof FormData || body instanceof Blob
        ? body
        : body ? JSON.stringify(body) : options.body,
    }),

  /**
   * POST que devuelve también el sobre entero, para los campos que el servidor manda al lado de
   * `data` (p. ej. `tipoCuenta` al registrar un cobro). `api.post` sigue devolviendo solo `data`.
   */
  postConSobre: async <T, S extends object = Record<string, unknown>>(
    endpoint: string,
    body?: unknown,
    options: RequestInit = {},
  ): Promise<RespuestaConSobre<T, S>> =>
    (await fetchWithAuth(
      endpoint,
      {
        ...options,
        method: 'POST',
        body: body instanceof FormData || body instanceof Blob
          ? body
          : body ? JSON.stringify(body) : options.body,
      },
      (json, status) => unwrapConSobre<T, S>(json, status),
    )) ?? { data: undefined as T, sobre: null },

  put: <T>(endpoint: string, body?: unknown, options: OpcionesPedido = {}) =>
    fetchWithAuth<T>(endpoint, {
      ...options,
      method: 'PUT',
      body: body instanceof FormData || body instanceof Blob
        ? body
        : body ? JSON.stringify(body) : options.body,
    }),

  patch: <T>(endpoint: string, body?: unknown, options: RequestInit = {}) =>
    fetchWithAuth<T>(endpoint, {
      ...options,
      method: 'PATCH',
      body: body instanceof FormData || body instanceof Blob
        ? body
        : body ? JSON.stringify(body) : options.body,
    }),

  delete: <T>(endpoint: string, body?: unknown, options: RequestInit = {}) =>
    fetchWithAuth<T>(endpoint, {
      ...options,
      method: 'DELETE',
      body: body ? JSON.stringify(body) : undefined,
    }),
}

export { ApiError }
export type { UserProfile }
