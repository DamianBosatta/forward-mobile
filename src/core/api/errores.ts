import { ApiError } from '@/core/api/client'
import type { CodigoError } from '@/libs/api-client/generated/codigos-error'

const FALLBACK_MESSAGE = 'No se pudo completar la operación.'

/**
 * Lo que escribe cada motor en el `TypeError` con el que `fetch` rechaza cuando el pedido no llega
 * al servidor. No hay un tipo ni un código que lo distinga: sólo el texto. React Native (okhttp /
 * NSURLSession) manda «Network request failed»; el resto cubre los tests (Node) y la web.
 */
const TEXTOS_DE_FALLA_DE_RED = [
  /^network request failed$/i, // React Native
  /^failed to fetch$/i, // Chrome, Edge
  /networkerror/i, // Firefox
  /load failed/i, // Safari
  /fetch failed/i, // Node (undici)
]

/**
 * True si `e` es el rechazo de `fetch` por un pedido que no llegó al servidor. Mira el texto además
 * del tipo a propósito: un `TypeError` también es lo que tira un bug de la pantalla («x is not a
 * function»), y presentarlo como "sin conexión" mandaría a revisar una red que anda bien.
 */
export function esFallaDeRed(e: unknown): boolean {
  return e instanceof TypeError && TEXTOS_DE_FALLA_DE_RED.some((texto) => texto.test(e.message))
}

/** Cómo empieza todo aviso de "no hay red": una sola redacción, la usan {@link mensajeDeError} y las pantallas que le suman contexto. */
export const TEXTO_SIN_CONEXION = 'Sin conexión'
export const MENSAJE_SIN_CONEXION = `${TEXTO_SIN_CONEXION}. Revisá tu red e intentá de nuevo.`
const MENSAJE_TIEMPO_AGOTADO = 'La conexión tardó demasiado. Intentá de nuevo.'

/** True si `e` es el corte por plazo de `fetchWithTimeout` (`AbortController.abort()` → `AbortError`). */
export function esTiempoAgotado(e: unknown): boolean {
  // Por nombre y no por `instanceof Error`: el `DOMException` de abort no hereda de `Error` en todos los motores.
  return typeof e === 'object' && e !== null && (e as { name?: unknown }).name === 'AbortError'
}

/** Lo que contesta el intermediario (proxy, balanceador) cuando la API no está: un corte o un despliegue. Un 500 lo contesta la API. */
const ESTADOS_SIN_SERVIDOR: readonly unknown[] = [502, 503, 504]

/**
 * True when the request got no answer from the API: it never arrived ({@link esFallaDeRed}), it hit the time limit
 * ({@link esTiempoAgotado}) or the API was down (502, 503, 504). Either way the server may have stored it: anything with an idempotency key is kept on the
 * phone and resent with that same key, never a new one. One rule for every offline queue.
 */
export function esSinRespuesta(e: unknown): boolean {
  return esFallaDeRed(e) || esTiempoAgotado(e) || ESTADOS_SIN_SERVIDOR.includes((e as { status?: unknown } | null)?.status)
}

/**
 * True when a refresh got no answer ({@link esSinRespuesta}) and the last good data is still on the phone: the screen
 * keeps showing it, marked as saved. A server rejection (403, 404, 500) never qualifies: that data is not shown as good.
 */
export function conservaLoGuardado(error: unknown, hayDatos: boolean): boolean {
  return hayDatos && esSinRespuesta(error)
}

/** When the oldest saved data on the screen was stored, for its single mark. `undefined`: nothing on it is saved data. */
export function guardadoMasViejo(...consultas: { error: unknown; data: unknown; dataUpdatedAt: number }[]): number | undefined {
  const horas = consultas.filter((q) => conservaLoGuardado(q.error, q.data != null)).map((q) => q.dataUpdatedAt)
  return horas.length ? Math.min(...horas) : undefined
}

/**
 * True si `e` es un {@link ApiError} con ese código del catálogo de errores. Es como una pantalla
 * decide qué hacer: por código, nunca leyendo el texto del mensaje.
 */
export function esError(e: unknown, codigo: CodigoError): e is ApiError {
  return e instanceof ApiError && e.codigo === codigo
}

/**
 * 409 `TotalCambiado` (POST /Ventas con `totalEsperado`): el total de hoy, porque la venta NO se grabó. Es la única lectura de ese 409
 * (la pantalla de venta y la cola sin señal usan esta). Devuelve `{ total }` (null si el cuerpo no lo trae) o null si el error es otro.
 * Se reconoce también por la forma de su `data` (`{ total, lineas[] }`) cuando el catálogo lo trae como 'Desconocido'.
 */
export function totalCambiadoDe(e: unknown): { total: number | null } | null {
  if (!(e instanceof ApiError) || e.status !== 409) return null
  const d = e.data as { total?: unknown; lineas?: unknown } | undefined
  const conForma = typeof d?.total === 'number' && Array.isArray(d.lineas)
  if ((e.codigo as string | undefined) !== 'TotalCambiado' && !(e.codigo === 'Desconocido' && conForma)) return null
  return { total: typeof d?.total === 'number' ? d.total : null }
}

/**
 * El único lugar que convierte lo que recibe un `catch` (`unknown`) en el texto para el usuario: el
 * mensaje del servidor y, debajo, el motivo por campo (en los errores de validación el mensaje es
 * genérico y el motivo real viene en `errors`).
 */
export function mensajeDeError(e: unknown, porDefecto: string = FALLBACK_MESSAGE): string {
  if (esTiempoAgotado(e)) return MENSAJE_TIEMPO_AGOTADO
  if (!(e instanceof Error)) return porDefecto
  if (esFallaDeRed(e)) return MENSAJE_SIN_CONEXION
  const detalles = (e as Error & { errors?: unknown }).errors
  const lista = Array.isArray(detalles) ? detalles.filter((d): d is string => typeof d === 'string' && d.length > 0) : []
  const partes = [e.message, ...lista].filter((p) => p && p.trim().length > 0)
  return partes.length > 0 ? partes.join('\n') : porDefecto
}

/**
 * Por qué una consulta no tiene qué mostrar: el texto de su error o, si no llegó a salir porque no hay red (React Query la deja
 * en pausa, sin error), "Sin conexión". `porDefecto` queda para cuando no se sabe la causa.
 */
export function mensajeDeConsulta(q: { error: unknown; fetchStatus?: string }, porDefecto: string): string {
  if (!q.error && q.fetchStatus === 'paused') return MENSAJE_SIN_CONEXION
  return mensajeDeError(q.error, porDefecto)
}
