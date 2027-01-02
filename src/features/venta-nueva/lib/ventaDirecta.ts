import { esError } from '@/core/api/errores'
import { hasCapability } from '@/core/auth/lib/capabilities'
import type { ModulePermission } from '@/libs/api-client/types'
import { faltaStock, type YaReservadas } from './avisos'
import type { LineaCarrito } from './carrito'

/**
 * Venta directa (se lleva ahora): retiro en el local con entrega inmediata, como el modo mostrador de la web
 * (EntregaSection). Requiere CAP_OPERAR_CAJA.
 */
export const puedeVentaDirecta = (permisos: ModulePermission[] | null | undefined) => hasCapability(permisos, 'CAP_OPERAR_CAJA')

export const TEXTO_VENTA_DIRECTA = {
  titulo: 'Venta directa (se lleva ahora)',
  ayuda: 'Descuenta el stock y la deja entregada',
  fijo: 'Retira en el local · Fijo',
  sinConexion: 'Necesita conexión',
  sinStock: 'Sin stock en este depósito: no se puede vender directo.',
  confirmarTitulo: '¿Confirmar venta directa?',
  confirmarTexto: 'Se descuenta el stock y la venta queda entregada.',
  noPasaPorAutorizacion: 'La venta directa se entrega ahora y no pasa por autorización: corregí esto o desactivá la venta directa para armarla como pedido.',
  cesionNoPermitida: 'En una venta directa no se puede ceder comisión: la cesión necesita autorización antes de entregar.',
} as const

/** Sin red o con el servidor caído (502/503/504): en los dos casos no hubo respuesta y no se sabe si se grabó. */
export const SIN_SENAL_DIRECTA = 'El servidor no respondió: la venta directa no se guarda en el teléfono ni queda en Pendientes. Tocá Confirmar de nuevo: no se duplica.'

const SIN_STOCK = 'No hay stock suficiente para llevarse esto ahora. Sacá los productos sin stock o bajá la cantidad y confirmá de nuevo.'
const DEBAJO_DEL_MINIMO = 'Hay un precio por debajo del mínimo rentable: en una venta directa no se puede vender así. Revisá los descuentos y confirmá de nuevo.'

/** Mensaje claro (X4) para los rechazos propios de la venta directa; null si el error es otro. */
export function mensajeDeErrorVentaDirecta(e: unknown): string | null {
  if (esError(e, 'VentaMostradorSinStock')) return SIN_STOCK
  if (esError(e, 'VentaMostradorDebajoDelMinimo')) return DEBAJO_DEL_MINIMO
  return null
}

/** Líneas que no se pueden llevar ahora: la misma cuenta de stock que el resto de la venta. */
export const lineasSinStockDirecta = (lineas: LineaCarrito[], verCantidades: boolean, yaReservadas?: YaReservadas) =>
  lineas.filter((l) => faltaStock(l, verCantidades, yaReservadas))
