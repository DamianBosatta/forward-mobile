import type { Query, QueryClient } from '@tanstack/react-query'
import { esSinRespuesta } from '@/core/api/errores'

/** Lo que está en pantalla y no tuvo respuesta: sigue colgado, o se cortó. Lo que el servidor rechazó no entra. */
const sinRespuesta = (q: Query) => q.state.fetchStatus === 'fetching' || esSinRespuesta(q.state.error)

/**
 * Vuelve a pedir, ya, las lecturas de la pantalla que no tuvieron respuesta. Solo esas: pedir todo de nuevo gastaría el
 * cupo por minuto del usuario. Lo colgado se corta primero (React Query, si no, se sube al pedido viejo), en silencio y
 * sin volver atrás para que la pantalla no pase por "ni carga ni datos". Las escrituras no son consultas: no las toca.
 */
export function reintentarLecturas(qc: QueryClient) {
  const claves = new Set(qc.getQueryCache().findAll({ type: 'active', predicate: sinRespuesta }).map((q) => q.queryHash))
  const filtro = { type: 'active' as const, predicate: (q: Query) => claves.has(q.queryHash) }
  void qc.cancelQueries(filtro, { silent: true, revert: false })
  void qc.refetchQueries(filtro)
}
