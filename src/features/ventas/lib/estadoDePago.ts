import type { components } from '@/libs/api-client/generated/schema'

type FacturaVigente = components['schemas']['FacturaVigenteDto']

/**
 * Estado de pago de la venta para el detalle (MF-01, solo lectura). Misma regla que `resolvePagoBadge`
 * de la web (`apps/web/src/features/ventas/core/domain/pago-estado.ts`; vive fuera de `@forward/reglas`,
 * así que esta copia no tiene chequeo de hash: se cambian juntas).
 *
 * El servidor manda un conjunto cerrado: 'Pagada' (todo cobrado en plata), 'Saldada' (sin pendiente, con al
 * menos una nota de crédito), 'Parcial', 'Pendiente' e 'Historica'. 'Historica' sale por dos motivos que no
 * se distinguen solos: una venta anterior al sistema de imputación y cualquier venta que todavía no se
 * entregó (el monto pagado queda en null hasta la entrega). Solo la entregada muestra "Histórico"; en la
 * otra el seguimiento de pago todavía no aplica y no se muestra nada.
 */
export function etiquetaDeEstadoPago(estadoPago: string | null | undefined, entregada: boolean): string | null {
  if (estadoPago === 'Historica') return entregada ? 'Histórico' : null
  if (estadoPago === 'Pagada' || estadoPago === 'Saldada' || estadoPago === 'Parcial' || estadoPago === 'Pendiente') return estadoPago
  // Un valor que el conjunto no conoce no se inventa: no se muestra.
  return null
}

/** Factura vigente de la venta tal como la manda el servidor: número y estado ("0001-00001234 · Registrada"). */
export function textoDeFactura(factura: FacturaVigente | null | undefined): string | null {
  if (!factura) return null
  return [factura.numero, factura.estado].filter(Boolean).join(' · ')
}
