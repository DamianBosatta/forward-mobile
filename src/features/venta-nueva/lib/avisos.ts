import { calcularTotalesVenta } from '@/features/ventas/lib/totalVenta'
import type { TipoDocumento } from '@/features/clientes/components/SeleccionarClienteSheet'
import { precioServidor, totalEstimado, type LineaCarrito } from './carrito'
import { isLineaSinStock } from '@/features/ventas/lib/venta-form-retiro'
import { MENSAJE_TOPE_SIN_CONFIGURAR, avisoPiso, avisoTope } from './linea'

/**
 * Avisos de la venta ANTES de guardar (plan 9 §2.1), con lo que el servidor ya mandó (tope del
 * perfil, precio mínimo, costo con permiso, stock). No deciden nada: al confirmar, el servidor
 * vuelve a evaluar todo (y además mira deuda vencida y tope de crédito del cliente).
 */
export interface ContextoAvisos {
  tipo: TipoDocumento
  tope: number
  exento: boolean
  descuentoGeneral: number
  /**
   * Ve cantidades de stock (`CAP_VER_CANTIDADES_STOCK`). Sin la capacidad el servidor manda `disponible = 0` y la
   * falta de stock sale de `puedeVenderse`. Sin indicar, se compara contra `disponible`.
   */
  verCantidades?: boolean
  /** `CAP_VENDER_SIN_STOCK`: vende sin stock y sin autorización; la falta de stock no manda el pedido a autorizar. */
  venderSinStock?: boolean
  /** Editar una venta: lo que ya tenía por producto (`productoId` → unidades). Ya está descontado del `disponible`. */
  yaReservadas?: YaReservadas
}

/** Unidades que la venta que se edita ya tenía, por `productoId`: el servidor ya las descontó del `disponible`. */
export type YaReservadas = Readonly<Record<string, number>>

/**
 * Lo que se puede vender de la línea: el `disponible`, más lo que esta venta ya tenía si se está editando (el servidor
 * ya lo descontó). Una sola cuenta para la advertencia de la oferta, la revisión y los avisos.
 */
export const disponibleParaLinea = (l: LineaCarrito, yaReservadas?: YaReservadas): number =>
  l.producto.disponible + (yaReservadas?.[l.productoId] ?? 0)

/**
 * La línea pide más de lo que se puede vender: con cantidades, contra `disponible` (más lo que la venta editada ya
 * tenía); sin ellas, `puedeVenderse`.
 */
export const faltaStock = (l: LineaCarrito, verCantidades = true, yaReservadas?: YaReservadas): boolean =>
  isLineaSinStock({ cantidad: l.cantidad, stockDisponible: disponibleParaLinea(l, yaReservadas), puedeVenderse: l.producto.puedeVenderse }, verCantidades)

/** La falta de stock de la línea manda la venta a autorización, salvo con `CAP_VENDER_SIN_STOCK`. Una sola regla para el aviso y para `avisosDeVenta`. */
export const faltaStockPideAutorizacion = (l: LineaCarrito, ctx: Pick<ContextoAvisos, 'verCantidades' | 'venderSinStock' | 'yaReservadas'>): boolean =>
  !ctx.venderSinStock && faltaStock(l, ctx.verCantidades, ctx.yaReservadas)

/** Descuento compuesto de la línea con el general: (1 − ítem) × (1 − general), como el servidor. */
export const pctCompuesto = (item: number, general: number) => 100 * (1 - (1 - item / 100) * (1 - general / 100))

/** Alguna línea o el descuento general pasan el tope de descuento del vendedor (con tope configurado). */
export function superaElTope(lineas: LineaCarrito[], descuentoGeneral: number, tope: number, exento: boolean): boolean {
  return [...lineas.map((l) => l.descuentoPct), descuentoGeneral].some((p) => avisoTope(p, tope, exento) === 'porAutorizar')
}

export function avisosVenta(lineas: LineaCarrito[], ctx: ContextoAvisos): { porAutorizar: string[]; rechazos: string[] } {
  const topes = [...lineas.map((l) => l.descuentoPct), ctx.descuentoGeneral].map((p) => avisoTope(p, ctx.tope, ctx.exento))
  const pisos = lineas.map((l) => avisoPiso(l.producto, precioServidor(l.producto), pctCompuesto(l.descuentoPct, ctx.descuentoGeneral)))
  const superaTope = topes.includes('porAutorizar')
  const esPedido = ctx.tipo === 'Pedido'
  const porAutorizar: string[] = []
  const rechazos: string[] = []
  if (topes.includes('sinConfigurar')) rechazos.push(MENSAJE_TOPE_SIN_CONFIGURAR)
  if (superaTope && !esPedido) rechazos.push('Un presupuesto no admite descuentos por encima de tu tope: el sistema lo va a rechazar.')
  if (pisos.includes('rojo')) rechazos.push('Un precio queda debajo del costo: el sistema lo va a rechazar.')
  if (!esPedido) return { porAutorizar, rechazos }
  if (superaTope) porAutorizar.push('un descuento supera tu tope')
  if (pisos.includes('amarillo')) porAutorizar.push('un precio queda debajo del mínimo')
  if (lineas.some((l) => faltaStockPideAutorizacion(l, ctx))) porAutorizar.push('falta stock')
  return { porAutorizar, rechazos }
}

/** Totales ESTIMADOS (el real lo calcula el servidor al guardar). */
export function totalesEstimados(lineas: LineaCarrito[], descuentoGeneral: number, flete = 0) {
  const subtotal = totalEstimado(lineas)
  // RED-06: el total es el del servidor, con el descuento general SIN redondear (`calcularTotalesVenta`).
  const { montoDescuento, total } = calcularTotalesVenta({ subtotalBruto: subtotal, descuentoGeneralPct: descuentoGeneral, cargoFlete: flete })
  return { subtotal, descuento: montoDescuento, flete, total }
}
