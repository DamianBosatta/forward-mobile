import { API_URL } from '@/core/api/client'
import { esEstadoCompra } from '@/core/constants/estados'
import { numeroDeCompra } from './numero'

/** `GET /Compras/{id}/pedido`: la nota de pedido para el proveedor, en PDF y sin precios. */
export function urlPedidoCompra(id: string): string {
  return `${API_URL}/api/v1/Compras/${id}/pedido?formato=Pdf`
}

export function nombreArchivoPedido(compra: { id: string; numero?: number | null }): string {
  return `PEDIDO-${numeroDeCompra(compra)}.pdf`
}

/** El servidor responde 400 con una compra cancelada, anulada o eliminada: ahí la acción no se ofrece. */
export function sePuedeCompartirElPedido(compra: { estado?: unknown; eliminada?: boolean | null }): boolean {
  return !compra.eliminada && esEstadoCompra(String(compra.estado), 'NotaPedido', 'Confirmado', 'Entregado')
}
