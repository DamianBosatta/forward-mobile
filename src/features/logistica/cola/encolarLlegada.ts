import { nuevaClaveIdempotencia } from '@/core/utils/idempotencia'
import { encolarAccion, type AccionEnCola } from './colaConsola'

interface Visita {
  hojaDeRutaId: string
  /** Every stop of the visit (`visitaDe`): they were all reached at once and travel in one request. */
  paradaIds: string[]
  clienteNombre: string
}

/** "¡Llegué!": `llegoEn` is the time of the tap (`ahora`), stored and never recomputed when it is sent. */
export function encolarLlegada(usuarioId: string, v: Visita, ahora = Date.now()): AccionEnCola {
  return encolarAccion(usuarioId, {
    ...comun(v), tipo: 'llegada', cuerpo: { paradaIds: v.paradaIds, llegoEn: new Date(ahora).toISOString() },
  }, ahora)
}

/** "Deshacer" of that arrival. */
export function encolarDeshacerLlegada(usuarioId: string, v: Visita, ahora = Date.now()): AccionEnCola {
  return encolarAccion(usuarioId, { ...comun(v), tipo: 'deshacerLlegada', cuerpo: { paradaIds: v.paradaIds } }, ahora)
}

const comun = ({ hojaDeRutaId, paradaIds, clienteNombre }: Visita) =>
  ({ clave: nuevaClaveIdempotencia(), hojaDeRutaId, paradaId: paradaIds[0], clienteNombre })
