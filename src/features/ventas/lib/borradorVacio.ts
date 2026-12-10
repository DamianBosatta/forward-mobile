import type { BorradorVenta } from '@/libs/api-client/ventas'
import { colaReservaBorrador, type VentaEnCola } from '@/features/venta-sin-senal/lib/cola'

/** Cuánto tiene que llevar sin cambios un borrador en 0 para darlo por abandonado. */
export const MINUTOS_SIN_CAMBIOS = 30

/** Sin zona (`Z` o `±hh:mm`) la hora se leería como la del teléfono y podría correrse horas: no se usa. */
const CON_ZONA = /(Z|[+-]\d{2}:?\d{2})$/i

interface Cuando {
  /** Cuándo contestó el servidor, en ms: la antigüedad se mide contra lo que él dijo, no contra un dato viejo en caché. */
  leidoEn: number
  /** Es el de la venta en curso de este teléfono, o se está editando. */
  enUso: boolean
  cola: readonly VentaEnCola[]
}

/**
 * Un borrador que quedó en 0 y nadie va a retomar: se puede ocultar y borrar solo (borradores en cero, S6). Se tiene que
 * cumplir todo, y ante la duda es que no. Uno con productos nunca lo es (S7), ni uno que la cola sin señal necesita (S8).
 */
export function esBorradorVacioAbandonado(
  b: Pick<BorradorVenta, 'id' | 'cantidadLineas' | 'fechaModificacion'>, { leidoEn, enUso, cola }: Cuando,
): boolean {
  if (b.cantidadLineas !== 0 || enUso || colaReservaBorrador(cola, b.id)) return false
  if (typeof b.fechaModificacion !== 'string' || !CON_ZONA.test(b.fechaModificacion)) return false
  // Una fecha ilegible da NaN, y toda comparación con NaN es falsa.
  return leidoEn - Date.parse(b.fechaModificacion) >= MINUTOS_SIN_CAMBIOS * 60_000
}
