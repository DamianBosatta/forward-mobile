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
 * MMKV Persister for TanStack Query
 * Uses synchronous storage to prevent UI flickers and improve performance.
 */
export const mmkvPersister = {
  persistClient: async (client: PersistedClient) => {
    storage.set(CLAVE_CACHE, serializarCliente(client))
  },
  restoreClient: async () => {
    const cache = storage.getString(CLAVE_CACHE)
    if (!cache) return undefined
    return JSON.parse(cache)
  },
  removeClient: async () => {
    storage.remove(CLAVE_CACHE)
  },
}

// Exporting as default or named as needed by _layout.tsx
export const asyncStoragePersister = mmkvPersister // Maintaining name compatibility or updating layout
