import { onlineManager } from '@tanstack/react-query'
import { api } from '@/core/api/client'
import type { VentaDetalleDto } from '@/libs/api-client/types'
import { guardarBorradorVenta } from '@/libs/api-client/ventas'
import { claveCanonica } from './comparar'
import { descartarConReintento } from './descartarConReintento'
import { autoguardadoDesdeVenta } from './hidratar'
import type { AutoguardadoVenta } from './payload'

/** El borrador como está ahora en el servidor. Falla si no se pudo leer o si la respuesta no tiene la forma esperada. */
export async function releerBorrador(ventaId: string): Promise<{ version: number; valores: AutoguardadoVenta }> {
  const d = await api.get<VentaDetalleDto | undefined>(`/api/v1/Ventas/${ventaId}`)
  if (typeof d?.venta?.version !== 'number' || !Array.isArray(d.detalles)) throw new Error('El borrador releído no tiene la forma esperada.')
  return { version: d.venta.version, valores: autoguardadoDesdeVenta(d) }
}

/** Lo último que este teléfono supo de un borrador, para reconocer después si alguien lo cambió. */
export interface BorradorConocido {
  version: number
  /** Autoguardados que se mandaron y cuya respuesta no se conoce (`claveCanonica`): si el servidor tiene uno, lo escribió este teléfono. */
  sinConfirmar: string[]
}

/** Nadie más tocó el borrador. Lo que falta o no se puede leer (viene del disco) cuenta como cambiado. */
export function sigueIgual(srv: { version: number; valores: AutoguardadoVenta }, conocido: BorradorConocido | null | undefined): boolean {
  if (srv.version === conocido?.version) return true
  return Array.isArray(conocido?.sinConfirmar) && conocido.sinConfirmar.includes(claveCanonica(srv.valores))
}

interface Opciones {
  descartar: (ventaId: string) => Promise<unknown>
  conocido: BorradorConocido | null | undefined
  /** Se pregunta justo antes de borrar, después de releer: nadie lo está usando ni lo necesita. */
  libre: () => boolean
  /**
   * Solo si en el servidor no tiene productos. `vaciado`: el carrito que el vendedor dejó en cero; si el servidor sigue
   * como lo conocíamos, con los productos que se sacaron, primero se guarda eso y después se borra.
   */
  soloVacio?: { vaciado?: AutoguardadoVenta }
}

/**
 * Borra un borrador en segundo plano solo si en el servidor sigue como este teléfono lo dejó: antes de cada intento se
 * relee. Ante cualquier duda queda. Nunca falla ni avisa. Devuelve `true` si no queda nada por hacer (se borró, ya no
 * estaba, o cambió y se queda) y `false` si conviene probar más adelante (sin señal, o alguien lo está usando).
 */
export async function descartarSiNoCambio(ventaId: string, { descartar, conocido, libre, soloVacio }: Opciones): Promise<boolean> {
  let ocupado = false
  const resuelto = await descartarConReintento(async (id) => {
    let srv = await releerBorrador(id)
    if (!sigueIgual(srv, conocido)) return
    const vaciado = soloVacio?.vaciado
    if (vaciado && vaciado.items.length === 0 && srv.valores.items.length > 0 && libre()) {
      const { version } = await guardarBorradorVenta(id, srv.version, { ...vaciado })
      srv = await releerBorrador(id)
      if (srv.version !== version) return
    }
    if (soloVacio && srv.valores.items.length > 0) return
    // Sin señal el descarte quedaría en pausa y saldría mucho después, sin volver a mirar.
    ocupado = !libre() || !onlineManager.isOnline()
    if (!ocupado) await descartar(id)
  }, ventaId)
  return resuelto && !ocupado
}
