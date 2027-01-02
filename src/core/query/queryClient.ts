import { MutationCache, QueryCache, QueryClient, type DefaultOptions, type Query } from '@tanstack/react-query'
import { esSinRespuesta } from '@/core/api/errores'
import { conectarFocoConAppState } from './focusManager'
import { inicioKeys } from '@/core/query/inicioKeys'
import { invalidarInicio } from '@/libs/api-client/invalidaciones'
import { registrarClienteParaRestaurar } from './persistConfig'

export { inicioKeys } from './inicioKeys'

/**
 * REQ-01: how long a list stays fresh by default. Short, because the lists show money and stock that other devices change;
 * what is slow-moving sets its own longer `staleTime` in its query (catalog, categories, depositos).
 */
export const STALE_TIME_DEFAULT = 10_000

/**
 * El servidor dijo que esto no se puede ver (403) o que ya no está (404). Un 500 no: es una falla suya, no una negativa.
 * Por `status` y no por la clase del error: es lo único que hace falta para decidir.
 */
function esRechazo(error: unknown): boolean {
  const status = (error as { status?: unknown } | null)?.status
  return status === 403 || status === 404
}

/**
 * Lo guardado de una lectura que el servidor rechaza se tira acá, una sola vez para toda la app: si quedara, el próximo
 * corte de señal lo volvería a mostrar como "lo último guardado" y a escribir en el teléfono ({@link debePersistir}).
 * La consulta queda en error con esa misma falla y sin dato.
 */
function crearQueryCache(): QueryCache {
  // Con reintentos, el rechazo puede no ser la última falla (403 y después un corte): se anota al pasar.
  const rechazadas = new WeakSet<object>()
  const cache = new QueryCache({
    onSuccess: (_data, query) => { rechazadas.delete(query) },
    onError: (error, query) => {
      const rechazada = rechazadas.delete(query) || esRechazo(error)
      if (!rechazada || query.state.data === undefined) return
      // `fetchMeta` se limpia: sin lista no hay "falló la página siguiente". `dataUpdatedAt` queda a propósito: con 0, la
      // copia del teléfono que entra tarde (persistConfig) parecería más nueva y traería de vuelta el dato rechazado.
      query.setState({ ...query.state, data: undefined, fetchMeta: null })
    },
  })
  cache.subscribe((evento) => {
    if (evento.type === 'updated' && evento.action.type === 'failed' && esRechazo(evento.action.error)) rechazadas.add(evento.query)
  })
  return cache
}

/**
 * El QueryClient de la app (app/_layout.tsx). Los tests lo crean con esto para tener la misma
 * configuración; `consultas` pisa los valores por defecto de las consultas (p. ej. `retry: false`).
 */
export function crearQueryClient(consultas: DefaultOptions['queries'] = {}): QueryClient {
  // El foco de react-query sigue a AppState: sin esto el polling sigue con la app en segundo plano.
  conectarFocoConAppState()
  const queryClient: QueryClient = new QueryClient({
    queryCache: crearQueryCache(),
    // Inicio resume Ventas y Compras: cualquier mutación lo puede mover, también una que falló (un 409
    // al autorizar: la venta cambió). Una sola regla acá en vez de una invalidación en cada mutación.
    // Sin devolver la promesa: react-query esperaría el refetch de Inicio (siempre montado) antes de
    // terminar la mutación. Afuera las que no cambian datos (`meta.noRefrescaInicio`, p. ej. el escaneo).
    mutationCache: new MutationCache({
      onSettled: (_data, _error, _variables, _contexto, mutation) => {
        if (mutation.meta?.noRefrescaInicio) return
        // Si la regla de la propia mutación ya trajo el resumen después de enviarla, no se pide dos veces.
        const yaRefrescado = queryClient
          .getQueryCache()
          .findAll({ queryKey: inicioKeys.all })
          .some((q) => q.state.dataUpdatedAt >= mutation.state.submittedAt)
        if (!yaRefrescado) void invalidarInicio(queryClient)
      },
    }),
    defaultOptions: {
      queries: { staleTime: STALE_TIME_DEFAULT, gcTime: 24 * 60 * 60_000, retry: 1, ...consultas },
      // S10: una sola política para todas las mutaciones: sin red fallan en el acto con "Sin conexión" y el formulario queda
      // para reintentar. En pausa vivirían solo en memoria y se perderían al cerrar la app. Lo que sí trabaja sin señal
      // no pasa por acá: se guarda en su cola del disco (`core/offline/colasEnDisco`).
      mutations: { networkMode: 'always' },
    },
  })
  // Una mutación que pasa `networkMode: undefined` pisa el valor de arriba y React Query lo toma como 'online': quedaría en
  // pausa en memoria, y se perdería al salir de la cuenta (`clear`) o al cerrar la app. Sin valor, vale la política de la app.
  const conDefaults = queryClient.defaultMutationOptions.bind(queryClient)
  queryClient.defaultMutationOptions = (opciones) => {
    const completas = conDefaults(opciones)
    return completas.networkMode ? completas : { ...completas, networkMode: 'always' }
  }
  // MP-05: el catálogo guardado entra a este cliente después del arranque (persistConfig).
  registrarClienteParaRestaurar(queryClient)
  return queryClient
}

function esListaInfinita(query: Query): boolean {
  const data = query.state.data as { pages?: unknown; pageParams?: unknown } | undefined
  if (data && typeof data === 'object' && Array.isArray(data.pages) && Array.isArray(data.pageParams)) return true
  return (query.queryKey as unknown[]).includes('infinite')
}

/** Qué consultas se guardan en el teléfono para abrir sin conexión. */
export function debePersistir(query: Query): boolean {
  // Un refresco que no tuvo respuesta deja la consulta en error con el último dato bueno adentro: ese se sigue guardando
  // (si no, la mala señal borraría lo guardado justo cuando hace falta). Lo que respondió con una falla (500), no; y lo rechazado
  // (403, 404) ya no tiene dato: lo tira `crearQueryCache`.
  const { status, data, error } = query.state
  if (status !== 'success' && !(data !== undefined && esSinRespuesta(error))) return false
  // `null` es "no hay dato" (p. ej. el servidor todavía no tiene el endpoint): no vale para después.
  if (query.state.data === null) return false
  if (query.meta && query.meta.persist === false) return false
  // Las listas infinitas (`{ pages, pageParams }`) crecen sin tope y se vuelven a pedir de la primera página: no se guardan.
  if (esListaInfinita(query)) return false
  const queryKey = query.queryKey as string[]
  const isHeavy = queryKey.includes('catalogoStock') || queryKey.includes('list')
  return !isHeavy
}

/**
 * Mutaciones que se guardan: ninguna. Lo que se hace sin señal va en las colas del disco
 * (`core/offline/colasEnDisco`), no acá: ninguna mutación registra `mutationKey` ni `setMutationDefaults`, así que una
 * guardada no se puede reanudar al reiniciar la app ("No mutationFn found") y solo dejaría en el
 * disco datos del negocio, o secretos (el cambio de contraseña lleva la actual y la nueva).
 */
export function debePersistirMutacion(): boolean {
  return false
}

/** Qué se guarda en el teléfono (`dehydrateOptions` de PersistQueryClientProvider). */
export const opcionesDePersistencia = {
  shouldDehydrateQuery: debePersistir,
  shouldDehydrateMutation: debePersistirMutacion,
}
