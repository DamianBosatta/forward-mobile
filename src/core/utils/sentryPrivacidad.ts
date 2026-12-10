import * as Sentry from '@sentry/react-native'
import type { Breadcrumb, ErrorEvent, TransactionEvent } from '@sentry/react-native'
import { withoutQueryString as sinQuery } from './logger'

/**
 * Sentry privacy rules (SEG-06, OPS-05): breadcrumbs and events never carry a query string (search terms typed by
 * the user), and the only user data attached is the opaque user id (no name, email or username).
 */

const LIMPIAR_EN_MIGAS = ['url', 'from', 'to'] as const

/** A path segment that is an id: digits, a uuid or a long hex string. Route patterns (`[id]`) and words stay. */
const SEGMENTO_ID = /(\/)(?:\d+|[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}|[0-9a-f]{24,})(?=[/?#\s]|$)/gi

/**
 * S4 (screen timing): query string out (`sinQuery`) and every id segment turned into `[id]`, so only the route
 * pattern (`/ventas/[id]`) is ever sent, never the concrete path.
 */
export function rutaSinIds(texto: string): string {
  return sinQuery(texto).replace(SEGMENTO_ID, '$1[id]')
}

/** `Sentry.init({ beforeBreadcrumb })`: strips the query string from http and navigation crumbs. */
export function limpiarMigaDePan(miga: Breadcrumb): Breadcrumb {
  const salida: Breadcrumb = { ...miga }
  if (typeof salida.message === 'string') salida.message = sinQuery(salida.message)
  if (salida.data) {
    const data: Record<string, unknown> = { ...salida.data }
    for (const clave of LIMPIAR_EN_MIGAS) if (typeof data[clave] === 'string') data[clave] = rutaSinIds(data[clave] as string)
    salida.data = data
  }
  return salida
}

/** `Sentry.init({ beforeSend })`: strips the query string from the request, the exception messages and the event message. */
export function limpiarEvento(evento: ErrorEvent): ErrorEvent {
  const salida: ErrorEvent = { ...evento }
  if (salida.request) {
    const { query_string: _consulta, ...resto } = salida.request
    salida.request = { ...resto, ...(typeof resto.url === 'string' ? { url: sinQuery(resto.url) } : {}) }
  }
  if (typeof salida.message === 'string') salida.message = sinQuery(salida.message)
  if (salida.exception?.values) {
    salida.exception = {
      ...salida.exception,
      values: salida.exception.values.map((v) => (typeof v.value === 'string' ? { ...v, value: sinQuery(v.value) } : v)),
    }
  }
  if (salida.breadcrumbs) salida.breadcrumbs = salida.breadcrumbs.map(limpiarMigaDePan)
  return salida
}

const LIMPIAR_EN_SPANS = ['url', 'http.url', 'url.full'] as const
/** Raw pieces of the URL (query string without "?", fragment): dropped, never redacted. */
const QUITAR_EN_SPANS = ['http.query', 'http.fragment'] as const

type Datos = Record<string, unknown> | undefined

/** Navigation attributes that hold a route: pattern only. `route.url` and `route.params.*` carry the concrete values. */
const RUTAS_EN_SPANS = ['route.name', 'route.path', 'previous_route.name'] as const
const QUITAR_RUTA_CONCRETA = (clave: string) => clave === 'route.url' || clave.startsWith('route.params.')

const limpiarDatos = (datos: Datos): Datos => {
  if (!datos) return datos
  const salida = { ...datos }
  for (const clave of LIMPIAR_EN_SPANS) if (typeof salida[clave] === 'string') salida[clave] = rutaSinIds(salida[clave] as string)
  for (const clave of RUTAS_EN_SPANS) if (typeof salida[clave] === 'string') salida[clave] = rutaSinIds(salida[clave] as string)
  for (const clave of Object.keys(salida)) if (QUITAR_RUTA_CONCRETA(clave)) delete salida[clave]
  for (const clave of QUITAR_EN_SPANS) delete salida[clave]
  return salida
}

/**
 * `Sentry.init({ beforeSendTransaction })`: `beforeSend` does not run on performance transactions, whose spans carry the
 * request URL (with the search text) in `description` and `data`. Same query-string rule as events.
 */
export function limpiarTransaccion(transaccion: TransactionEvent): TransactionEvent {
  const salida: TransactionEvent = { ...transaccion }
  if (typeof salida.transaction === 'string') salida.transaction = rutaSinIds(salida.transaction)
  if (salida.request) salida.request = limpiarEvento({ request: salida.request } as ErrorEvent).request
  if (salida.contexts?.trace?.data) salida.contexts = { ...salida.contexts, trace: { ...salida.contexts.trace, data: limpiarDatos(salida.contexts.trace.data) as never } }
  if (salida.spans) {
    salida.spans = salida.spans.map((span) => ({
      ...span,
      ...(typeof span.description === 'string' ? { description: rutaSinIds(span.description) } : {}),
      ...(span.data ? { data: limpiarDatos(span.data) as never } : {}),
    }))
  }
  if (salida.breadcrumbs) salida.breadcrumbs = salida.breadcrumbs.map(limpiarMigaDePan)
  return salida
}

interface Sesion { user: { id: string } | null }
interface Tienda { getState: () => Sesion; subscribe: (oyente: (s: Sesion) => void) => () => void }

/** Attaches only the user id to Sentry events while a session is open, and clears it on logout. Returns the unsubscribe. */
export function vincularUsuarioASentry(tienda: Tienda): () => void {
  let ultimo: string | null | undefined
  const aplicar = (s: Sesion) => {
    const id = s.user?.id ?? null
    if (id === ultimo) return
    ultimo = id
    Sentry.setUser(id ? { id } : null)
  }
  aplicar(tienda.getState())
  return tienda.subscribe(aplicar)
}
