import { hydrate, type QueryClient } from '@tanstack/react-query'
import type { PersistedClient } from '@tanstack/react-query-persist-client'
import { storage } from '../utils/storage'

const CLAVE_CACHE = 'REACT_QUERY_OFFLINE_CACHE'

/**
 * Lo ya serializado de cada dato guardado (MP-02). `dehydrate` arma objetos nuevos en cada ciclo, pero el
 * `data` de una consulta que no cambió es el mismo objeto (react-query comparte la estructura), así que el
 * catálogo de miles de productos no se vuelve a pasar por `JSON.stringify` cada vez que cambia otra consulta.
 * La clave es el propio objeto: cuando nadie lo usa más, el recolector lo suelta junto con su texto.
 */
const datosSerializados = new WeakMap<object, string>()

function serializarDato(data: unknown): string {
  if (data === null || typeof data !== 'object') return JSON.stringify(data) ?? 'null'
  let texto = datosSerializados.get(data)
  if (texto === undefined) {
    texto = JSON.stringify(data)
    datosSerializados.set(data, texto)
  }
  return texto
}

type ConsultaGuardada = PersistedClient['clientState']['queries'][number]

/** El último dato bueno de un refresco que no tuvo respuesta se guarda como bueno: al reabrir, la falla ya no dice nada. */
const sinLaFalla = (q: ConsultaGuardada): ConsultaGuardada =>
  q.state.status === 'error' ? { ...q, state: { ...q.state, status: 'success', error: null, fetchFailureCount: 0, fetchFailureReason: null } } : q

function serializarConsulta(consulta: ConsultaGuardada): string {
  const { state, ...resto } = consulta
  const { data, ...estado } = state
  const estadoSinDato = JSON.stringify(estado)
  const conDato = data === undefined ? estadoSinDato : `${estadoSinDato.slice(0, -1)},"data":${serializarDato(data)}}`
  return `${JSON.stringify(resto).slice(0, -1)},"state":${conDato}}`
}

/** Lo mismo que `JSON.stringify(client)` pero reusando el texto de los datos que no cambiaron. */
export function serializarCliente(client: PersistedClient): string {
  const { clientState, ...resto } = client
  const consultas = clientState.queries.map(serializarConsulta).join(',')
  const { queries: _consultas, ...restoDelEstado } = clientState
  return `${JSON.stringify(resto).slice(0, -1)},"clientState":${JSON.stringify(restoDelEstado).slice(0, -1)},"queries":[${consultas}]}}`
}

/**
 * MP-05: el catálogo de venta (hasta 20 páginas de 1000 productos) es lo que más pesa del caché y `restoreClient`
 * lo pasaba entero por `JSON.parse` antes de mostrar nada. Ahora cada consulta de catálogo se guarda en su propia
 * clave de MMKV y el bloque principal solo lleva la lista de esas claves (`diferidas`): al arrancar se lee el
 * bloque principal y el catálogo entra cuando el hilo queda libre (`requestIdleCallback`; `InteractionManager` ya no existe en react-native 0.88), con `hydrate`, que
 * no pisa lo que ya se haya bajado de la red mientras tanto. Un caché guardado por la versión anterior (todo en un
 * bloque) se restaura igual y el próximo guardado ya lo parte.
 */
const PREFIJO_DIFERIDA = `${CLAVE_CACHE}:diferida:`

const esDiferida = (consulta: ConsultaGuardada): boolean => consulta.queryKey.includes('catalogoVenta')

/** El cliente donde entran las consultas diferidas; lo registra `crearQueryClient`. */
let clienteDeLaApp: QueryClient | null = null
export function registrarClienteParaRestaurar(queryClient: QueryClient): void {
  clienteDeLaApp = queryClient
}

/** Las claves de las consultas diferidas que hay en disco. */
let clavesEnDisco = new Set<string>()
/** Lo último que se escribió de cada una (el dato, no el texto: no se duplica el catálogo en memoria). */
const firmasEscritas = new Map<string, { data: unknown; dataUpdatedAt: number; status: string }>()
const firmaDe = (e: { data: unknown; dataUpdatedAt: number; status: string }) => ({ data: e.data, dataUpdatedAt: e.dataUpdatedAt, status: e.status })
const mismaFirma = (a: ReturnType<typeof firmaDe> | undefined, b: ReturnType<typeof firmaDe>) =>
  !!a && a.data === b.data && a.dataUpdatedAt === b.dataUpdatedAt && a.status === b.status

/** Restauraciones diferidas sin terminar: mientras haya, el disco guarda lo que todavía no entró al cache. */
let restauracionesPendientes = 0
/** Sube con cada `removeClient`: una restauración diferida de antes ya no entra. */
let generacion = 0

/** Una consulta diferida del disco; si está corrupta se ignora (el catálogo se vuelve a bajar de la red). */
function leerDiferida(clave: string): ConsultaGuardada[] {
  try {
    const texto = storage.getString(clave)
    return texto ? [JSON.parse(texto) as ConsultaGuardada] : []
  } catch {
    return []
  }
}

function restaurarDiferidas(claves: string[], queryClient: QueryClient): void {
  const miGeneracion = generacion
  restauracionesPendientes++
  requestIdleCallback(() => {
    try {
      if (miGeneracion !== generacion) return
      const queries = claves.flatMap(leerDiferida)
      hydrate(queryClient, { mutations: [], queries })
      // Lo que acaba de entrar ya está en disco: el próximo guardado no lo reescribe.
      for (const clave of claves) {
        const consulta = queries.find((q) => `${PREFIJO_DIFERIDA}${q.queryHash}` === clave)
        const viva = consulta ? queryClient.getQueryCache().get(consulta.queryHash) : undefined
        if (viva) firmasEscritas.set(clave, firmaDe(viva.state))
      }
    } finally {
      restauracionesPendientes--
    }
  })
}

function guardarDiferidas(consultas: ConsultaGuardada[]): string[] {
  // Sin terminar la restauración el cache todavía no tiene el catálogo: no se toca lo que hay en disco.
  if (restauracionesPendientes > 0) return [...clavesEnDisco]
  const claves: string[] = []
  for (const consulta of consultas) {
    const clave = `${PREFIJO_DIFERIDA}${consulta.queryHash}`
    claves.push(clave)
    const firma = firmaDe(consulta.state)
    if (mismaFirma(firmasEscritas.get(clave), firma)) continue
    storage.set(clave, serializarConsulta(consulta))
    firmasEscritas.set(clave, firma)
  }
  for (const vieja of clavesEnDisco) {
    if (claves.includes(vieja)) continue
    storage.remove(vieja)
    firmasEscritas.delete(vieja)
  }
  clavesEnDisco = new Set(claves)
  return claves
}

/**
 * MMKV Persister for TanStack Query
 * Uses synchronous storage to prevent UI flickers and improve performance.
 */
export const mmkvPersister = {
  persistClient: async (client: PersistedClient) => {
    const queries = client.clientState.queries.map(sinLaFalla)
    const claves = guardarDiferidas(queries.filter(esDiferida))
    const principal = serializarCliente({ ...client, clientState: { ...client.clientState, queries: queries.filter((q) => !esDiferida(q)) } })
    storage.set(CLAVE_CACHE, `${principal.slice(0, -1)},"diferidas":${JSON.stringify(claves)}}`)
  },
  restoreClient: async () => {
    const cache = storage.getString(CLAVE_CACHE)
    if (!cache) return undefined
    let principal: PersistedClient & { diferidas?: string[] }
    try {
      principal = JSON.parse(cache)
    } catch {
      // Un bloque ilegible (cortado a la mitad) no tiene arreglo: se descarta y la app arranca sin caché.
      storage.remove(CLAVE_CACHE)
      return undefined
    }
    const { diferidas, ...cliente } = principal
    const claves = Array.isArray(diferidas) ? diferidas : []
    clavesEnDisco = new Set(claves)
    if (claves.length === 0) return cliente
    if (clienteDeLaApp) {
      restaurarDiferidas(claves, clienteDeLaApp)
    } else {
      // Sin cliente registrado no hay dónde entrarlas después: se leen ahora, como antes.
      cliente.clientState.queries.push(...claves.flatMap(leerDiferida))
    }
    return cliente
  },
  removeClient: async () => {
    generacion++
    for (const clave of clavesEnDisco) storage.remove(clave)
    clavesEnDisco = new Set()
    firmasEscritas.clear()
    storage.remove(CLAVE_CACHE)
  },
}

// Exporting as default or named as needed by _layout.tsx
export const asyncStoragePersister = mmkvPersister // Maintaining name compatibility or updating layout
