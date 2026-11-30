import { useColaConsola } from '../cola/useColaConsola'

/** Dónde está una entrega que se guardó en el teléfono: esperando señal, ya mandada o rechazada por el servidor. */
export type EstadoEntregaGuardada = 'enElTelefono' | 'enviada' | 'paraRevisar'

/**
 * F702: el aviso "Entrega guardada en el teléfono" vale mientras la entrega espera en la cola. Cuando sale (la cola la
 * mandó y se vació de ella) pasa a `enviada`; si el servidor la rechazó, `paraRevisar`. `clave` es la de la cola (la
 * clave de idempotencia con que se guardó); sin clave la entrega no se guardó en el teléfono y no hay aviso (`null`).
 */
export function useEntregaGuardada(clave: string | null | undefined): EstadoEntregaGuardada | null {
  const { items } = useColaConsola()
  if (!clave) return null
  const accion = items.find((a) => a.clave === clave)
  if (!accion) return 'enviada'
  return accion.estado.tipo === 'revisar' ? 'paraRevisar' : 'enElTelefono'
}
