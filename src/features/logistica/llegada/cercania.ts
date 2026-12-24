import type { PosicionViaje } from '@/libs/api-client/types'
import type { PuntoDelMapa } from '../consola/hojaDeRuta'

/*
 * When to ask "¿Llegaste a…?". One question per stop and approach:
 * - near: 150 m, the radius the server uses to say the truck was at a stop (`ReglasDelViaje.CercaMetros`);
 * - a reading less precise than 100 m says nothing (`LimitesDelGps.PrecisionMaximaMetros`);
 * - a stop already asked is asked again only after a reading farther than twice the radius (the server's rule for loose
 *   GPS noise), so a jitter at the border, "Todavía no" or a long unloading never repeat the question.
 */
export const CERCA_METROS = 150
export const LEJOS_METROS = CERCA_METROS * 2
export const PRECISION_MAXIMA_METROS = 100

const RADIO_TIERRA_METROS = 6_371_000
const rad = (grados: number) => (grados * Math.PI) / 180

export function metrosEntre(a: PuntoDelMapa, b: PuntoDelMapa): number {
  const dLat = rad(b.latitud - a.latitud)
  const dLon = rad(b.longitud - a.longitud)
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.latitud)) * Math.cos(rad(b.latitud)) * Math.sin(dLon / 2) ** 2
  return 2 * RADIO_TIERRA_METROS * Math.asin(Math.min(1, Math.sqrt(h)))
}

export interface VisitaCercana {
  visita: string
  punto: PuntoDelMapa | null
}

interface Entrada {
  /** Visits already asked in this approach (persisted: the screen may be off between readings). */
  preguntadas: readonly string[]
  /** The readings that arrived together, oldest first. */
  lecturas: readonly PosicionViaje[]
  /** Every pending visit; the ones no longer here are forgotten. */
  pendientes: readonly VisitaCercana[]
  /** The next stop. `marcada`: "¡Llegué!" is already there, so nothing is asked. */
  proxima: { visita: string; marcada: boolean } | null
}

export function seguirCercania({ preguntadas, lecturas, pendientes, proxima }: Entrada): { preguntadas: string[]; preguntar: boolean } {
  const puntos = new Map<string, PuntoDelMapa[]>()
  for (const { visita, punto } of pendientes) puntos.set(visita, [...(puntos.get(visita) ?? []), ...(punto ? [punto] : [])])
  const hechas = new Set(preguntadas.filter((v) => puntos.has(v)))
  let preguntar = false
  for (const lectura of lecturas) {
    if ((lectura.precisionMetros ?? 0) > PRECISION_MAXIMA_METROS) continue
    const distancia = (visita: string) => Math.min(Infinity, ...(puntos.get(visita) ?? []).map((p) => metrosEntre(lectura, p)))
    for (const visita of [...hechas]) {
      if (distancia(visita) <= LEJOS_METROS) continue
      hechas.delete(visita)
      // Passed by and left within the same batch: asking now would be late.
      if (visita === proxima?.visita) preguntar = false
    }
    if (proxima && !hechas.has(proxima.visita) && distancia(proxima.visita) <= CERCA_METROS) {
      hechas.add(proxima.visita)
      preguntar = !proxima.marcada
    }
  }
  return { preguntadas: [...hechas], preguntar }
}
