import type { VentaHeaderDto } from '@/libs/api-client/types'
import { direccionDeEntrega, nombreDelCliente, type ClienteNombrable } from '@/core/utils/cliente'

interface ConNumero { codigoPedido?: string | null; codigoPresupuesto?: string | null }

/** Número de la venta: el del pedido (A00001) o el del presupuesto (P-00001), como en la web. Sin número: `null`. */
export const numeroDeVenta = (v: ConNumero): string | null => v.codigoPedido || v.codigoPresupuesto || null

/** El número de la venta; un borrador que todavía no tiene muestra el comienzo del id. */
export const codigoDeVenta = (v: ConNumero & { id: string }) => numeroDeVenta(v) ?? v.id.slice(0, 8).toUpperCase()

export const tipoDeVenta = (h: Pick<VentaHeaderDto, 'tipoOperacion'>) => (h.tipoOperacion === 1 ? 'Presupuesto' : 'Pedido')

/** "Dirección · nombre": el cliente se identifica por la dirección; el nombre va aparte. */
export function rotuloCliente(c: ClienteNombrable): string {
  const nombre = nombreDelCliente(c)
  return nombre ? `${direccionDeEntrega(c)} · ${nombre}` : direccionDeEntrega(c)
}

const DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado']

/**
 * "entrega el jueves 22/10": el día guardado en la venta ("YYYY-MM-DD"), tomado tal cual (como `cabeceraDesdeVenta`)
 * para que ninguna zona horaria lo corra. Sin fecha (retiro en el local), null.
 */
export function entregaTexto(fechaEntrega: string | null | undefined): string | null {
  const dia = fechaEntrega?.match(/^(\d{4})-(\d{2})-(\d{2})/)
  if (!dia) return null
  const semana = new Date(Date.UTC(Number(dia[1]), Number(dia[2]) - 1, Number(dia[3]))).getUTCDay()
  return `entrega el ${DIAS[semana]} ${dia[3]}/${dia[2]}`
}

/** "3 productos · 34 unidades". */
export function resumenDeLineas(lineas: { cantidad: number }[]): string {
  const unidades = lineas.reduce((n, l) => n + l.cantidad, 0)
  return `${lineas.length} ${lineas.length === 1 ? 'producto' : 'productos'} · ${unidades} ${unidades === 1 ? 'unidad' : 'unidades'}`
}
