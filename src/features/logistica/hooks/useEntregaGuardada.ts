import { useRef } from 'react'
import { useColaConsola } from '../cola/useColaConsola'

/**
 * Dónde está una entrega que se guardó en el teléfono: esperando señal, ya mandada, rechazada por el servidor (para
 * revisar) o descartada por el chofer después de revisarla.
 */
export type EstadoEntregaGuardada = 'enElTelefono' | 'enviada' | 'paraRevisar' | 'descartada'

/**
 * F702: el aviso "Entrega guardada en el teléfono" vale mientras la entrega espera en la cola. Cuando la cola la manda
 * y sale de ella pasa a `enviada`; si el servidor la rechazó, `paraRevisar`, y si el chofer la descarta desde ahí,
 * `descartada` (no se mandó). `clave` es la de la cola (la clave de idempotencia con que se guardó); sin clave la
 * entrega no se guardó en el teléfono y no hay aviso (`null`).
 */
export function useEntregaGuardada(clave: string | null | undefined): EstadoEntregaGuardada | null {
  const { items } = useColaConsola()
  // Lo último que se vio de esta clave: salir de la cola desde "para revisar" es un descarte, no un envío.
  const ultimo = useRef<{ clave: string; estado: EstadoEntregaGuardada } | null>(null)
  if (!clave) return null
  const accion = items.find((a) => a.clave === clave)
  const previo = ultimo.current?.clave === clave ? ultimo.current.estado : null
  const estado: EstadoEntregaGuardada = accion
    ? accion.estado.tipo === 'revisar' ? 'paraRevisar' : 'enElTelefono'
    : previo === 'paraRevisar' || previo === 'descartada' ? 'descartada' : 'enviada'
  ultimo.current = { clave, estado }
  return estado
}
