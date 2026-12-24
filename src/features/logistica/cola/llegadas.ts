import { resuelveParada, type AccionEnCola } from './colaConsola'

/** The stops an action is about: an arrival and its undo carry every stop of the visit. */
export const paradasDe = (a: AccionEnCola): string[] =>
  (a.tipo === 'llegada' || a.tipo === 'deshacerLlegada' ? a.cuerpo.paradaIds : [a.paradaId])

const espera = (a: AccionEnCola) => a.estado.tipo === 'esperando'

/** Is an undo of that stop's arrival still waiting to be sent? Once the stop is resolved the server ignores it. */
export const esperaDeshacer = (cola: AccionEnCola[], paradaId: string): boolean =>
  cola.some((a) => espera(a) && a.tipo === 'deshacerLlegada' && paradasDe(a).includes(paradaId))

/** Is a report (delivery, collection or their "no") of any stop still waiting to be sent? */
export const hayReporteEsperando = (cola: AccionEnCola[]): boolean => cola.some((a) => espera(a) && resuelveParada(a))

/**
 * Must a report of that stop still wait behind something? A visit action (arrival, undo, postponement) stops holding
 * reports once it failed with the phone not simply offline (a timeout or a server failure: `fallosDelTope`), and so does
 * any visit action waiting behind it. It stays queued and keeps retrying.
 */
export function retieneReporte(cola: AccionEnCola[], paradaId: string): boolean {
  const conFallo = new Set<string>()
  for (const a of cola.filter(espera)) {
    const paradas = paradasDe(a)
    const fallo = a.estado.tipo === 'esperando' && (a.estado.fallosDelTope ?? 0) > 0
    if (!resuelveParada(a) && (fallo || paradas.some((id) => conFallo.has(id)))) paradas.forEach((id) => conFallo.add(id))
    else if (paradas.includes(paradaId)) return true
  }
  return false
}

/**
 * What goes out next: the oldest waiting action not yet tried in this round (`yaProbada`). A visit action also waits for
 * the older ones of its stops: the server gets them in the order they happened (a late "Volver más tarde" would clear a
 * newer arrival). A report never waits here: every older action of its stop was already tried in this round, or is a visit
 * action behind one that failed in it; a failure that is only the phone being offline ended the round (`fallaTransitoria`).
 */
export function siguienteEnSalir(cola: AccionEnCola[], yaProbada: (a: AccionEnCola) => boolean): AccionEnCola | undefined {
  const trabadas = new Set<string>()
  for (const a of cola.filter(espera)) {
    const paradas = paradasDe(a)
    if (!yaProbada(a) && (resuelveParada(a) || !paradas.some((id) => trabadas.has(id)))) return a
    paradas.forEach((id) => trabadas.add(id))
  }
  return undefined
}

/**
 * When the driver arrived at the stop, as he sees it: the server's value plus what is still waiting on the phone. The
 * first mark stays; "Deshacer" and "Volver más tarde" clear it, as on the server.
 */
export function llegadaEnPantalla(paradaId: string, delServidor: string | null | undefined, cola: AccionEnCola[]): string | null {
  return cola.filter((a) => espera(a) && paradasDe(a).includes(paradaId)).reduce<string | null>((llegada, a) => {
    if (a.tipo === 'llegada') return llegada ?? a.cuerpo.llegoEn
    return a.tipo === 'deshacerLlegada' || a.tipo === 'posponer' ? null : llegada
  }, delServidor ?? null)
}
