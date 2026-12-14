import type { CuerpoEntregaParada, MedioCobroChofer } from '@/libs/api-client/logistica'
import type { components } from '@/libs/api-client/generated/schema'
import { formatearNumero, leerNumero } from '@/core/utils/numero'
import { mensajeDelServidor } from '@/features/compras/lib/mensaje-error'
import { conEscalaDeDinero } from '@/libs/validations/generated/reglas'
import { z } from 'zod'
import { ApiError } from '@/core/api/client'
import { esError } from '@/core/api/errores'
import type { CodigoError } from '@/libs/api-client/generated/codigos-error'

export interface LineaCobroForm {
  medio: MedioCobroChofer | null
  monto: string
  fotoUrl: string | null
}

/**
 * Lo que viaja en la línea: el monto que cargó el chofer, sin "Te dio" ni vuelto (S8). Si en efectivo cobra de más,
 * viaja todo y el servidor lo deja a favor en la cuenta del cliente.
 */
export function montoDeLinea(l: LineaCobroForm): number | null {
  return leerNumero(l.monto)
}

/** El monto de la línea solo si es plata de verdad (mayor a cero y con a lo sumo 2 decimales, como el servidor): 100,555 no es un monto (F701). */
export function montoValidoDeLinea(l: LineaCobroForm): number | null {
  const monto = montoDeLinea(l)
  if (monto == null || monto <= 0) return null
  return conEscalaDeDinero(z.number(), 'El monto').safeParse(monto).success ? monto : null
}

/** Solo observaciones del chofer y, si devuelve, el motivo de la devolución (TODO API: sin campo propio, viaja acá). */
export function observacionesDeEntrega(observaciones: string, motivoDevolucion?: string | null): string | undefined {
  return [motivoDevolucion ? `Devolución: ${motivoDevolucion}` : null, observaciones.trim()].filter(Boolean).join(' · ') || undefined
}

/** Lo que el chofer puede elegir para cobrar (S13). "No paga" no es un medio: no lleva líneas (S8). */
const TIPOS_DEL_CHOFER = ['Efectivo', 'Transferencia', 'Cheque'] as const

/**
 * Los medios del servidor que ve el chofer: uno por tipo, en orden fijo. El servidor manda dos de tipo Transferencia
 * ("Tarjeta / Billetera virtual" y "Transferencia bancaria"); el chofer ve una sola y viaja la bancaria (la billetera
 * se distingue por la foto). Sin nombre que coincida, el primero del tipo. Un servidor viejo todavía puede mandar Tarjeta.
 */
export function mediosDelChofer(medios: MedioCobroChofer[] | undefined): MedioCobroChofer[] {
  return TIPOS_DEL_CHOFER.flatMap((t) => {
    const deTipo = (medios ?? []).filter((m) => m.tipo === t)
    const elegido = t === 'Transferencia' ? deTipo.find((m) => /transferencia/i.test(m.nombre)) ?? deTipo[0] : deTipo[0]
    return elegido ? [elegido] : []
  })
}

/** Cómo lo ve el chofer: la transferencia se llama siempre "Transferencia", sea cual sea el nombre del servidor. */
export function nombreDelMedio(m: Pick<MedioCobroChofer, 'nombre' | 'tipo'>): string {
  return m.tipo === 'Transferencia' ? 'Transferencia' : m.nombre
}

/** Chofer-03--productos: por qué vuelve la mercadería. TODO API: sin campo propio por devolución, viaja en las observaciones. */
export const MOTIVOS_DEVOLUCION = ['Vencido', 'Roto o dañado', 'No lo pidió', 'Otro'] as const

export interface FormEntrega {
  receptor: string
  observaciones: string
  /** Foto del remito firmado, ya subida. */
  remitoUrl: string | null
  /**
   * MR-05: la foto del remito sacada sin señal, guardada en el teléfono (nombre en `cola/fotoPendiente`). Alcanza para
   * cerrar la entrega, pero nunca va en el cuerpo: la cola la sube y recién ahí pone `evidenciaUrl`.
   */
  remitoLocal?: string | null
  lineas: LineaCobroForm[]
  /** Cantidad devuelta por renglón (`ventaDetalleId` → texto del campo). */
  devolucion: Record<string, string>
  /**
   * Cantidad devuelta por línea con fragancias (`productoPadreId` → texto del campo): el chofer dice cuántas unidades de
   * la línea vuelven y la oficina las reparte por fragancia. Viaja en `porRepartir`, nunca en `items`.
   */
  devolucionPorLinea?: Record<string, string>
  /** Solo viaja si hay devolución (observaciones, TODO API). */
  motivoDevolucion?: string | null
}

/** El cuerpo sin la clave: la clave la pone la consola, una por parada, para que los reintentos la repitan. */
export type EntregaArmada = Omit<CuerpoEntregaParada, 'claveIdempotencia'>

type LineaCobro = components['schemas']['LineaCobroEntregaInput']
type RenglonDevuelto = components['schemas']['NotaCreditoItemInput']
type LineaDevuelta = components['schemas']['DevolucionPorCantidadInput']
type RenglonParada = components['schemas']['LineaParadaDto']

const ERROR_CANTIDAD = 'Revisá las cantidades devueltas.'
const ERROR_TOPE = 'Se devuelve más de lo que se puede devolver de un producto.'

/**
 * Las cantidades cargadas (id → texto del campo) como números, sin las vacías ni las de cero. Una sola regla para el
 * renglón suelto y para la línea con fragancias: negativa o ilegible es un error, y pasarse del tope también.
 */
export function cantidadesDevueltas(valores: Record<string, string>, topes: Record<string, number>): { error: string } | { cantidades: { id: string; cantidad: number }[] } {
  const cantidades: { id: string; cantidad: number }[] = []
  for (const [id, valor] of Object.entries(valores)) {
    if (!valor.trim()) continue
    const cantidad = leerNumero(valor)
    if (cantidad == null || cantidad < 0) return { error: ERROR_CANTIDAD }
    if (cantidad > (topes[id] ?? 0)) return { error: ERROR_TOPE }
    if (cantidad > 0) cantidades.push({ id, cantidad })
  }
  return { cantidades }
}

/** Una fila del paso de devolución: un producto sin fragancias, o toda una línea con fragancias que se cuenta junta. */
export type FilaDevolucion =
  | { tipo: 'renglon'; renglon: RenglonParada }
  | { tipo: 'linea'; productoPadreId: string; lineaNombre: string; marca?: string | null; codigoPropio?: string | null; vendida: number; disponible: number }

/**
 * Agrupa lo que se puede devolver: los renglones con `productoPadreId` (fragancias de una línea) pasan a una sola fila por
 * línea, con lo vendido y lo que queda por devolver de todas sus fragancias; el resto queda como siempre. Sin nada
 * disponible no hay fila. Mantiene el orden en que aparece cada producto o línea.
 */
export function filasDeDevolucion(renglones: readonly RenglonParada[] | undefined): FilaDevolucion[] {
  const filas: FilaDevolucion[] = []
  const lineas = new Map<string, Extract<FilaDevolucion, { tipo: 'linea' }>>()
  for (const r of renglones ?? []) {
    const padre = r.productoPadreId
    if (!padre) {
      if ((r.cantidadDisponible ?? 0) > 0) filas.push({ tipo: 'renglon', renglon: r })
      continue
    }
    let fila = lineas.get(padre)
    if (!fila) {
      fila = { tipo: 'linea', productoPadreId: padre, lineaNombre: r.lineaNombre ?? r.productoNombre ?? 'Línea', marca: r.marca, codigoPropio: r.codigoPropio, vendida: 0, disponible: 0 }
      lineas.set(padre, fila)
      filas.push(fila)
    }
    fila.vendida += r.cantidadVendida ?? 0
    fila.disponible += r.cantidadDisponible ?? 0
  }
  return filas.filter((f) => f.tipo === 'renglon' || f.disponible > 0)
}

/** Lo que todavía puede volver de cada línea con fragancias (`productoPadreId` → unidades). */
export function topesPorLinea(renglones: readonly RenglonParada[] | undefined): Record<string, number> {
  const topes: Record<string, number> = {}
  for (const f of filasDeDevolucion(renglones)) if (f.tipo === 'linea') topes[f.productoPadreId] = f.disponible
  return topes
}

export function armarLinea(l: LineaCobroForm, n: number): { linea: LineaCobro } | { error: string } {
  if (!l.medio) return { error: `Elegí el medio del cobro ${n}.` }
  const monto = montoDeLinea(l)
  if (monto == null || monto <= 0) return { error: `El monto del cobro ${n} tiene que ser mayor a cero.` }
  // La misma regla de dinero que el servidor (numeric(18,2)): un 100,555 se frena acá y no entra en la cola offline.
  const escala = conEscalaDeDinero(z.number(), `El monto del cobro ${n}`).safeParse(monto)
  if (!escala.success) return { error: `${escala.error.issues[0].message}.` }
  const base = { medioPagoId: l.medio.id, monto, fotoUrl: l.fotoUrl ?? undefined }
  if (l.medio.tipo === 'Transferencia' && !l.fotoUrl) return { error: `Falta la foto del comprobante de la transferencia (cobro ${n}).` }
  // El cheque lo carga la oficina en la rendición: el chofer solo avisa con monto y foto (sin el arreglo `cheques`).
  if (l.medio.tipo === 'Cheque' && !l.fotoUrl) return { error: `Falta la foto del cheque (cobro ${n}).` }
  return { linea: base }
}

/**
 * Arma el cuerpo de la entrega con lo que hizo el chofer. Solo frena lo que el servidor rechazaría
 * seguro; precios, deuda e imputación los decide él.
 */
export function armarEntrega(
  f: FormEntrega,
  ctx: { exigeFotoRemito: boolean; disponibles: Record<string, number>; disponiblesPorLinea?: Record<string, number> },
): { entrega: EntregaArmada } | { error: string } {
  const receptor = f.receptor.trim()
  if (ctx.exigeFotoRemito && !f.remitoUrl && !f.remitoLocal) return { error: 'Falta la foto del remito firmado: sin ella no se cierra la entrega.' }

  const lineas: LineaCobro[] = []
  for (const [i, l] of f.lineas.entries()) {
    const r = armarLinea(l, i + 1)
    if ('error' in r) return r
    lineas.push(r.linea)
  }

  const sueltos = cantidadesDevueltas(f.devolucion, ctx.disponibles)
  if ('error' in sueltos) return sueltos
  const delasLineas = cantidadesDevueltas(f.devolucionPorLinea ?? {}, ctx.disponiblesPorLinea ?? {})
  if ('error' in delasLineas) return delasLineas
  const items: RenglonDevuelto[] = sueltos.cantidades.map(({ id, cantidad }) => ({ ventaDetalleId: id, cantidad }))
  const porRepartir: LineaDevuelta[] = delasLineas.cantidades.map(({ id, cantidad }) => ({ productoPadreId: id, cantidad }))
  // Sin líneas por cantidad el cuerpo es el de siempre ({ items }): su huella de idempotencia no cambia.
  const devolucion = items.length === 0 && porRepartir.length === 0 ? undefined
    : { ...(items.length > 0 ? { items } : {}), ...(porRepartir.length > 0 ? { porRepartir } : {}) }

  return {
    entrega: {
      nombreReceptor: receptor || undefined,
      evidenciaUrl: f.remitoUrl ?? undefined,
      observaciones: observacionesDeEntrega(f.observaciones, devolucion ? f.motivoDevolucion : null),
      cobro: lineas.length > 0 ? { imputacion: 'PedidoActual', lineas } : undefined,
      devolucion,
    },
  }
}

export type FalloEntrega =
  /** La clave ya se usó en otra parada: no se registró nada, hay que mandar una clave nueva. */
  | { tipo: 'claveUsada'; mensaje: string }
  /** La parada ya estaba registrada (un intento anterior llegó, quizás con otros datos): manda lo del servidor. */
  | { tipo: 'yaRegistrada'; mensaje: string }
  | { tipo: 'error'; mensaje: string }

/**
 * Qué hacer con un rechazo de `entregar`, decidido por el código del servidor y nunca por el texto (X4).
 * - 409 `ParadaYaReportada`: la parada ya tenía su resultado.
 * - 409 `ClaveIdempotenciaConOtroCuerpo`: el servidor usa el mismo código para dos casos y los distingue por `data`: con
 *   lo que quedó grabado (el resultado de la entrega, o el id de la parada) la clave es de esta parada y ya estaba
 *   registrada; sin `data` la clave pertenece a otra parada y no se registró nada.
 */
export function clasificarFalloEntrega(e: unknown): FalloEntrega {
  const mensaje = mensajeDelServidor(e, 'No se pudo registrar la entrega.')
  if (!(e instanceof ApiError) || e.status !== 409) return { tipo: 'error', mensaje }
  const es = (codigo: CodigoError): boolean => esError(e, codigo)
  if (es('ParadaYaReportada')) return { tipo: 'yaRegistrada', mensaje }
  if (es('ClaveIdempotenciaConOtroCuerpo')) return { tipo: e.data == null ? 'claveUsada' : 'yaRegistrada', mensaje }
  return { tipo: 'error', mensaje }
}

/** Kilómetros del recorrido como los dice el servidor: "850 m", "12,3 km". */
export function formatDistancia(metros: number): string {
  if (metros < 1000) return `${Math.round(metros)} m`
  return `${formatearNumero(metros / 1000, { minimo: 1, maximo: 1 })} km`
}

/**
 * Por qué el botón de confirmar está apagado (patrón "deshabilitado con la razón", PermPatrones panel 2).
 * La foto del remito exigida no apaga el botón: al tocarlo `armarEntrega` explica el faltante, como siempre.
 */
export function razonPendiente(ctx: { entregado: boolean; motivo: string | null; subiendo: boolean }): string | null {
  if (ctx.subiendo) return 'Subiendo la foto: esperá un momento'
  if (ctx.entregado) return null
  return ctx.motivo ? null : 'Falta elegir el motivo'
}
