import '@/libs/validations/mensajes-zod3'
import { CreateVentaCommandSchema } from '@/libs/validations/generated/generated/esquemas'
import { PorcentajeComisionCedidoSchema } from '@/libs/validations/generated/reglas'
import { METODO_ENTREGA, requiereFechaEntrega, type MetodoEntregaValue } from '@/features/ventas/lib/venta-form-retiro'
import type { CondicionPagoDto } from '@/features/clientes/lib/condicionesPago'
import type { LineaCarrito } from './carrito'

/** Lo que viaja al servidor: producto, cantidad y descuento. El precio lo pone el servidor. */
export interface ItemVenta { productoId: string; cantidad: number; descuentoPorcentaje: number }

/** Cabecera elegida en la pestaña Cabecera. `fecha` es un día "YYYY-MM-DD" de Argentina. */
export interface Cabecera {
  metodoEntrega: MetodoEntregaValue; fecha: string | null; flete: number; observaciones: string
  /** Tilde "Con factura" (solo el alta lo manda, como la web). Sin valor: todavía no se conoce el default y se omite. */
  conFactura?: boolean
  /** Condición de pago de la venta. Alta: la elegida (o la predeterminada del cliente). Edición: solo si se cambió. */
  condicionPago?: CondicionPagoDto
  /** Venta directa (se lleva ahora): retiro en el local, se descuenta el stock y queda entregada. Solo el alta de un Pedido. */
  entregaInmediata?: boolean
  /** Adónde va la venta (S2): una dirección de entrega activa del cliente. Sin valor, el servidor conserva la guardada o usa la principal. */
  direccionEntregaId?: string
}

/** Cuerpo del autoguardado (UpdateVentaCommand; el id y la versión los pone la llamada). */
export interface AutoguardadoVenta {
  descuentoGeneral: number
  metodoEntrega: MetodoEntregaValue
  items: ItemVenta[]
  fechaEntrega?: string
  cargoFlete?: number
  observaciones?: string
  condicionPago?: CondicionPagoDto
  direccionEntregaId?: string
}

export const itemsDe = (lineas: LineaCarrito[]): ItemVenta[] =>
  lineas.map((l) => ({ productoId: l.productoId, cantidad: l.cantidad, descuentoPorcentaje: l.descuentoPct }))

const SIN_CABECERA: Cabecera = { metodoEntrega: METODO_ENTREGA.Logistica, fecha: null, flete: 0, observaciones: '' }

/**
 * Snapshot del autoguardado, con las reglas de la web (buildUpdateVentaPayload): la fecha va salvo en la
 * venta directa (el retiro la lleva: es la fecha de retiro); el flete solo en logística propia (incluso 0: limpiarlo tiene que viajar); el retiro
 * deja el flete en 0 del lado del servidor. Las observaciones siempre viajan recortadas: sin la clave el
 * servidor conserva las notas guardadas y "" las borra (asi se puede vaciar una nota); `aAlta` las omite vacias.
 */
export function aAutoguardado(lineas: LineaCarrito[], descuentoGeneral = 0, cab: Cabecera = SIN_CABECERA): AutoguardadoVenta {
  const p: AutoguardadoVenta = { descuentoGeneral, metodoEntrega: cab.metodoEntrega, items: itemsDe(lineas) }
  if (requiereFechaEntrega(cab.entregaInmediata === true, cab.metodoEntrega) && cab.fecha) p.fechaEntrega = cab.fecha
  if (cab.metodoEntrega === METODO_ENTREGA.Logistica) p.cargoFlete = cab.flete
  p.observaciones = cab.observaciones.trim()
  if (cab.condicionPago) p.condicionPago = cab.condicionPago
  if (cab.direccionEntregaId) p.direccionEntregaId = cab.direccionEntregaId
  return p
}

/**
 * Autoguardado de un PEDIDO: el borrador nace Presupuesto en el servidor (CreateVentaBorradorCommand
 * no recibe tipo) y UpdateVenta rechaza en un Presupuesto todo descuento sobre el tope; un Pedido
 * legítimo quedaría en error permanente. El borrador guarda cada descuento hasta el tope y el valor
 * elegido viaja completo recién en el POST /Ventas del final (que lo manda a autorización).
 */
export function hastaElTope(v: AutoguardadoVenta, tope: number): AutoguardadoVenta {
  const t = (p: number) => Math.min(p, tope)
  return { ...v, descuentoGeneral: t(v.descuentoGeneral), items: v.items.map((i) => ({ ...i, descuentoPorcentaje: t(i.descuentoPorcentaje) })) }
}

/** ¿Algún descuento supera el tope? (con tope > 0; con 0 el servidor lo rechaza en cualquier tipo). */
export const superaElTope = (v: AutoguardadoVenta, tope: number) =>
  tope > 0 && [v.descuentoGeneral, ...v.items.map((i) => i.descuentoPorcentaje)].some((p) => p > tope)

type CreateVentaCommand = import('@/libs/api-client/generated/schema').components['schemas']['CreateVentaCommand']
/**
 * Cuerpo de POST /Ventas, atado al contrato (`CreateVentaCommand`): una clave que el comando no
 * tiene no compila. Los enums viajan como número, igual que la web y la venta de hoy.
 */
export type AltaVenta = Omit<CreateVentaCommand, 'tipoOperacion' | 'metodoEntrega' | 'vendedorId' | 'usuarioGeneradorId'> & {
  tipoOperacion: 1 | 2
  metodoEntrega: MetodoEntregaValue
}

export interface DatosAlta {
  clienteId: string
  depositoId: string
  esPedido: boolean
  claveIdempotencia: string
  motivoVentaSinStock?: string
  porcentajeComisionCedido?: number
}

/** Alta (buildVentaPayload de la web): el vendedor sale del token; el flete solo si es > 0; la cesión solo en Pedido. */
export function aAlta(lineas: LineaCarrito[], descuentoGeneral: number, cab: Cabecera, d: DatosAlta): AltaVenta {
  // La venta directa es siempre retiro en el local, sin fecha ni flete (como la web: EntregaSection).
  const directa = cab.entregaInmediata === true
  const cabAlta: Cabecera = directa ? { ...cab, metodoEntrega: METODO_ENTREGA.RetiroEnLocal, fecha: null, flete: 0 } : cab
  const { cargoFlete, observaciones, ...resto } = aAutoguardado(lineas, descuentoGeneral, cabAlta)
  const p: AltaVenta = {
    ...resto,
    clienteId: d.clienteId,
    depositoId: d.depositoId,
    tipoOperacion: d.esPedido ? 2 : 1,
    entregaInmediata: directa,
    claveIdempotencia: d.claveIdempotencia,
  }
  if (cargoFlete) p.cargoFlete = cargoFlete
  // Un alta no tiene notas guardadas que borrar: vacias se omiten.
  if (observaciones) p.observaciones = observaciones
  if (d.motivoVentaSinStock?.trim()) p.motivoVentaSinStock = d.motivoVentaSinStock.trim()
  if (d.esPedido && d.porcentajeComisionCedido) p.porcentajeComisionCedido = d.porcentajeComisionCedido
  // buildVentaPayload de la web: solo si el tilde ya tiene valor; si no, el servidor aplica el default de Configuración.
  if (cab.conFactura !== undefined) p.conFactura = cab.conFactura
  if (cab.condicionPago) p.condicionPago = cab.condicionPago
  return p
}

// tipoOperacion y metodoEntrega viajan como número (lo dice AltaVenta), el contrato los publica como texto.
const AltaVentaSchema = CreateVentaCommandSchema.omit({ tipoOperacion: true, metodoEntrega: true })

/**
 * Valida el alta con el esquema generado desde el contrato (C-010, L-26): los mismos límites que el
 * backend, así el error sale antes del POST. Devuelve el primer mensaje, o null si el alta es válida.
 * La cesión de comisión usa su regla compartida (venta/comision-cedida-rango-condicional).
 */
export function errorDeAltaVenta(alta: AltaVenta): string | null {
  const r = AltaVentaSchema.safeParse(alta)
  if (!r.success) return r.error.issues[0]?.message ?? 'Datos inválidos'
  if (alta.porcentajeComisionCedido != null) {
    const c = PorcentajeComisionCedidoSchema.safeParse(alta.porcentajeComisionCedido)
    if (!c.success) return c.error.issues[0]?.message ?? 'Datos inválidos'
  }
  return null
}

