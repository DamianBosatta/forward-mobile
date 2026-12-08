import { storage } from '@/core/utils/storage'
import { VIGENCIA_INTENTO_MS } from '@/core/utils/idempotencia'
import { useAuthStore } from '@/features/auth/store/auth.store'

/**
 * Borradores locales de operaciones que todavía no existen en el servidor (cobro, pago, transferencia) y punteros al
 * borrador del servidor de las que sí (venta, compra). Misma idea que la web (`drafts.store`): una clave por usuario y
 * operación, se guarda al cargar, se borra al confirmar, al descartar y al cerrar sesión a mano.
 *
 * Vence a las 24 h del último guardado, igual que la clave de idempotencia de esa plata (`VIGENCIA_INTENTO_MS`): un
 * borrador no sobrevive a su clave, y una clave nueva por un cobro viejo sería otra operación.
 */
export const VIGENCIA_BORRADOR_MS = VIGENCIA_INTENTO_MS
const PREFIJO = 'borradores:'

interface Guardado<T> { valor: T; en: number }

/** La clave del usuario de AHORA (se lee en cada llamada: el módulo carga antes del login). Sin sesión, no se guarda. */
const claveDe = (clave: string): string | null => {
  const usuarioId = useAuthStore.getState().user?.id
  return usuarioId ? `${PREFIJO}${usuarioId}:${clave}` : null
}

export function guardarBorrador<T>(clave: string, valor: T, ahora = Date.now()): void {
  const k = claveDe(clave)
  if (k) storage.set(k, JSON.stringify({ valor, en: ahora } satisfies Guardado<T>))
}

/** Lo guardado del usuario; lo vencido o ilegible no se devuelve (y se borra). */
export function leerBorrador<T>(clave: string, ahora = Date.now()): { valor: T; en: number } | null {
  const k = claveDe(clave)
  if (!k) return null
  const crudo = storage.getString(k)
  if (crudo === undefined) return null
  try {
    const g = JSON.parse(crudo) as Partial<Guardado<T>> | null
    if (g && typeof g.en === 'number' && g.valor !== undefined && ahora - g.en < VIGENCIA_BORRADOR_MS) return { valor: g.valor, en: g.en }
  } catch {
    // ilegible: se trata como vencido
  }
  storage.remove(k)
  return null
}

export function borrarBorrador(clave: string): void {
  const k = claveDe(clave)
  if (k) storage.remove(k)
}

/** Todos los borradores de un usuario (cerrar sesión a mano). */
export function borrarBorradoresDelUsuario(usuarioId: string): void {
  const prefijo = `${PREFIJO}${usuarioId}:`
  for (const k of storage.getAllKeys()) if (k.startsWith(prefijo)) storage.remove(k)
}
