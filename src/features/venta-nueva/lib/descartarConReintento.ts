import { ApiError } from '@/core/api/client'
import { esSinRespuesta } from '@/core/api/errores'
import { logger } from '@/core/utils/logger'

/** 409: el descarte chocó con un autoguardado que todavía se estaba grabando. Sin respuesta: pudo no llegar. */
const valeReintentar = (e: unknown) => (e instanceof ApiError && e.status === 409) || esSinRespuesta(e)
/** El servidor lo rechazó por lo que es (ya no es un borrador, ya no existe): pedirlo de nuevo da lo mismo. */
const rechazoDefinitivo = (e: unknown) =>
  e instanceof ApiError && e.status >= 400 && e.status < 500 && ![401, 408, 409, 429].includes(e.status)

/**
 * Descarta en segundo plano el borrador de una venta que ya terminó, con un solo reintento. Nunca falla ni avisa a la
 * persona (la venta ya está grabada o en la cola): deja registro. Devuelve `true` si no queda nada por hacer (se
 * descartó, o el servidor lo rechazó para siempre) y `false` si conviene probar más adelante.
 */
export async function descartarConReintento(descartar: (ventaId: string) => Promise<unknown>, ventaId: string): Promise<boolean> {
  try {
    await descartar(ventaId).catch((e: unknown) => {
      if (!valeReintentar(e)) throw e
      return descartar(ventaId)
    })
    return true
  } catch (e) {
    logger.warn('No se pudo descartar el borrador de una venta terminada', e)
    return rechazoDefinitivo(e)
  }
}
