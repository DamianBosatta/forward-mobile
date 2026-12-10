import { nuevaClaveIdempotencia } from '@/core/utils/idempotencia'
import { encolarAccion, type AccionEnCola } from './colaConsola'

interface Pospuesta {
  hojaDeRutaId: string
  /** The delivery's `paradaId`, or the `paradaCobroId` when `deCobro`. */
  paradaId: string
  clienteNombre: string
  deCobro: boolean
}

/**
 * "Volver más tarde" for the office: one action per tap, with a new key and the time of the tap (`ahora`, the same one
 * the phone shows). Both are stored and never recomputed, so every retry sends the same body with the same key.
 */
export function encolarPosponer(usuarioId: string, p: Pospuesta, ahora = Date.now()): AccionEnCola {
  const clave = nuevaClaveIdempotencia()
  return encolarAccion(usuarioId, { ...p, tipo: 'posponer', clave, cuerpo: { claveIdempotencia: clave, pasoEn: new Date(ahora).toISOString() } }, ahora)
}
