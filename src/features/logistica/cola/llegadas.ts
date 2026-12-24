import { resuelveParada, type AccionEnCola } from './colaConsola'

/** The stops an action is about: an arrival and its undo carry every stop of the visit. */
export const paradasDe = (a: AccionEnCola): string[] =>
  (a.tipo === 'llegada' || a.tipo === 'deshacerLlegada' ? a.cuerpo.paradaIds : [a.paradaId])

const espera = (a: AccionEnCola) => a.estado.tipo === 'esperando'

/** Is something of that stop still waiting to be sent? */
export const esperaDeParada = (cola: AccionEnCola[], paradaId: string): boolean =>
  cola.some((a) => espera(a) && paradasDe(a).includes(paradaId))

/** Is a report (delivery, collection) waiting behind `a`, on its stop or through another stop of a visit? */
export function tieneReporteDetras(cola: AccionEnCola[], a: AccionEnCola): boolean {
  const trabadas = new Set(paradasDe(a))
  return cola.slice(cola.findIndex((x) => x.clave === a.clave) + 1).filter(espera).some((x) => {
    if (!paradasDe(x).some((id) => trabadas.has(id))) return false
    paradasDe(x).forEach((id) => trabadas.add(id))
    return resuelveParada(x)
  })
}

/**
 * What goes out next: the oldest waiting action not yet tried in this round (`yaProbada`), unless an older one of the
 * same stop is still waiting. On one stop the server gets things in the order they happened: a late "Volver más tarde"
 * would clear a newer arrival. Other stops are not held.
 */
export function siguienteEnSalir(cola: AccionEnCola[], yaProbada: (a: AccionEnCola) => boolean): AccionEnCola | undefined {
  const trabadas = new Set<string>()
  for (const a of cola.filter(espera)) {
    const paradas = paradasDe(a)
    if (!yaProbada(a) && !paradas.some((id) => trabadas.has(id))) return a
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
