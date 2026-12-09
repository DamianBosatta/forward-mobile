import type { MotivoAutorizacionDetalle } from '@/libs/api-client/types'

export type MotivoConLinea = MotivoAutorizacionDetalle

export type TipoConflicto = 'stock' | 'margen' | 'descuento'

const TIPO_POR_MOTIVO: Record<string, TipoConflicto> = {
  StockInsuficiente: 'stock',
  MargenPorDebajoDelMinimo: 'margen',
  DescuentoExcedeTope: 'descuento',
}

export interface LineaMinima {
  id: string
  productoId?: string | null
  cantidad: number
}

export interface ConflictoDeLinea {
  tipo: TipoConflicto
  motivo: MotivoConLinea
  /** Solo stock: lo que pidió el cliente de ese producto (suma de sus líneas), lo que hay y lo que falta. null = no llegó. */
  pidio: number | null
  hay: number | null
  faltan: number | null
}

export interface LineaConConflicto<T> {
  detalle: T
  conflictos: ConflictoDeLinea[]
  /** Rojo si alguno es de stock; ámbar si son de precio o descuento. */
  severidad: 'stock' | 'precio'
}

export interface ReparticionDeLineas<T> {
  /** Las líneas que disparan algún motivo por línea, en el orden de la venta. */
  conLio: LineaConConflicto<T>[]
  /** El resto, que se colapsa. */
  sinLio: T[]
  /** Hay motivos por línea pero ninguno se pudo atar a una línea (servidor anterior): no se filtra nada. */
  sinVinculo: boolean
}

/** Las líneas que cada motivo señala: por `detalleId`, y si no por `productoId`; nunca por nombre. */
function lineasDelMotivo<T extends LineaMinima>(m: MotivoConLinea, detalles: T[]): T[] {
  if (m.detalleId) return detalles.filter((d) => d.id === m.detalleId)
  if (m.productoId) return detalles.filter((d) => d.productoId === m.productoId)
  return []
}

/**
 * Reparte las líneas de la venta entre las que tienen un problema (stock, margen o descuento) y las que no.
 * Solo presentación: totales, el chequeo de "no dejar el pedido vacío" y el cuerpo del pedido usan TODAS las líneas.
 */
export function repartirLineas<T extends LineaMinima>(
  detalles: T[],
  motivos: MotivoAutorizacionDetalle[] | null | undefined,
): ReparticionDeLineas<T> {
  const delServidor = (motivos ?? []) as MotivoConLinea[]
  const porLinea = delServidor.filter((m) => TIPO_POR_MOTIVO[m.motivo] && (m.detalleId || m.productoId))
  const mapa = new Map<string, ConflictoDeLinea[]>()
  for (const m of porLinea) {
    const tipo = TIPO_POR_MOTIVO[m.motivo]
    const lineas = lineasDelMotivo(m, detalles)
    const pidio = tipo === 'stock' && lineas.length > 0 ? lineas.reduce((s, l) => s + l.cantidad, 0) : null
    const faltan = tipo === 'stock' ? (m.cantidadFaltante ?? null) : null
    const hay = pidio !== null && faltan !== null ? Math.max(pidio - faltan, 0) : null
    for (const l of lineas) {
      mapa.set(l.id, [...(mapa.get(l.id) ?? []), { tipo, motivo: m, pidio, hay, faltan }])
    }
  }
  const conLio = detalles
    .filter((d) => mapa.has(d.id))
    .map((d) => {
      const conflictos = mapa.get(d.id)!
      return { detalle: d, conflictos, severidad: conflictos.some((x) => x.tipo === 'stock') ? 'stock' as const : 'precio' as const }
    })
  const sinLio = detalles.filter((d) => !mapa.has(d.id))
  return { conLio, sinLio, sinVinculo: conLio.length === 0 }
}

/** Solo hay motivos de la venta entera (deuda 16, crédito 32, cesión 8): ningún producto tiene problema. */
export function soloMotivosDeVenta(flags: number | null | undefined): boolean {
  const n = flags ?? 0
  return (n & (1 | 2 | 4)) === 0 && (n & (8 | 16 | 32)) !== 0
}
