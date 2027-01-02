import { storage } from '@/core/utils/storage'
import { registrarColaEnDisco } from '@/core/offline/colasEnDisco'
import { respaldarLoRoto } from '@/core/storage/respaldarLoRoto'
import { diaArgentina } from '@/core/utils/fecha'
import { redondear2 } from '@/libs/reglas/dinero'
import { errorDeAltaVenta, type AltaVenta } from '@/features/venta-nueva/lib/payload'
import { precioServidor, type LineaCarrito } from '@/features/venta-nueva/lib/carrito'
import { totalesEstimados } from '@/features/venta-nueva/lib/avisos'
import type { BorradorConocido } from '@/features/venta-nueva/lib/descartarSiNoCambio'
import type { ClienteNombrable } from '@/core/utils/cliente'
import type { EstadoVentaNombre } from '@/core/constants/estados'

/**
 * Vender sin señal (V9, D4): las ventas que no se pudieron mandar quedan en el teléfono y se mandan
 * solas cuando vuelve la señal (`enviarPendientes`). Solo la app (D1): el cuerpo es el de `POST /Ventas`
 * con su `claveIdempotencia`, generada UNA vez al encolar, así un reintento nunca graba otra venta.
 *
 * Se guarda en el MMKV de la app (`core/utils/storage`, cifrado), una cola por usuario como los
 * clientes recientes: cerrar sesión no la borra y otro usuario del mismo teléfono no la ve ni la manda.
 */

/** En qué paso del envío quedó la venta. Se guarda ANTES de cada llamada: si la app muere, se retoma de ahí. */
export type FaseEnvio =
  /** Todavía no se mandó nada: primero la vista previa, para comparar el precio. */
  | { paso: 'nueva' }
  /** Se intentó el alta al menos una vez: pudo haberse grabado, así que solo se reintenta el alta con la misma clave. */
  | { paso: 'altaEnviada' }
  /**
   * El precio cambió y se pidió el borrador en `desde` (ms): si no hubo respuesta, se busca antes de
   * crear otro. `totalServidor`: el total con el precio de hoy, según la vista previa.
   */
  | { paso: 'creandoBorrador'; desde: number; totalServidor: number | null }
  /** El borrador existe; falta cargarle las líneas. */
  | { paso: 'borradorCreado'; ventaId: string; version: number; totalServidor: number | null }

export type EstadoEnCola =
  /**
   * `intentos`: todos los fallos transitorios. `fallosDelTope`: solo los que cuentan para `TOPE_DE_INTENTOS`
   * (`fallosDelTopeTras`); falta en las colas guardadas por la versión anterior y vale cero.
   */
  | { tipo: 'esperando'; fase: FaseEnvio; intentos: number; fallosDelTope?: number }
  /** `total`: solo en una venta con factura (el neto que vio el vendedor no es lo que se grabó): el total con IVA que dijo el servidor al enviarla. */
  | { tipo: 'enviada'; ventaId: string; codigo: string | null; estado: EstadoVentaNombre | null; total?: number }
  /** El precio cambió al enviarse: quedó como borrador para revisarla (no se confirmó). */
  | { tipo: 'enBorradores'; ventaId: string; totalServidor: number | null }
  /**
   * El servidor la rechazó, o se detuvo por el tope de intentos (`TOPE_DE_INTENTOS`): no se reintenta sola; el vendedor
   * la revisa con este mensaje. `fase`: solo la detenida por el tope, el paso donde quedó (pudo haberse grabado), para
   * retomarla desde ahí con la misma clave (`reintentarVenta`). `ventaId`: solo si su borrador ya era otra venta, cuál es
   * (`null`: el servidor no lo dijo).
   */
  | { tipo: 'revisar'; mensaje: string; fase?: FaseEnvio; ventaId?: string | null }

/** Lo que el vendedor vio al vender: el total y el precio de cada producto (el del servidor, de la hora del catálogo). */
export interface LoQueVio {
  total: number
  /** productoId → precio unitario sobre el que se aplican los descuentos (`precioServidor`). */
  precios: Record<string, number>
}

/** Lo que el vendedor tenía en pantalla: el precio del servidor de cada línea y el total estimado (con descuento y flete). */
export function loQueVio(lineas: LineaCarrito[], descuentoGeneral: number, flete = 0): LoQueVio {
  return {
    precios: Object.fromEntries(lineas.map((l) => [l.productoId, precioServidor(l.producto)])),
    total: totalesEstimados(lineas, descuentoGeneral, flete).total,
  }
}

/**
 * El total que vio el vendedor en pantalla (con descuento y flete), el que va como `totalEsperado` cuando el servidor no
 * le mostró uno: nada se graba a un total que el vendedor no vio. Una sola cuenta para la pantalla y la cola (X1).
 */
export const totalVisto = (visto: LoQueVio): number => redondear2(visto.total)

export interface VentaEnCola {
  /** = `alta.claveIdempotencia`; identifica la venta en la cola. */
  clave: string
  /** El cuerpo exacto del POST /Ventas, con su `totalEsperado`. */
  alta: AltaVenta
  encoladaEn: number
  cliente: ClienteNombrable
  visto: LoQueVio
  estado: EstadoEnCola
  /**
   * El borrador del que salió la venta: se borra en el servidor recién cuando queda `enviada`, y ahí se quita de la entrada.
   * Falta en las colas guardadas por versiones anteriores, y se lee siempre con `borradorPendiente`.
   */
  borradorId?: string
  /**
   * Cómo estaba ese borrador al encolar: si después cambió (el vendedor lo reabrió, u otro dispositivo), no se borra. Si falta
   * (colas de versiones anteriores, o ya se sabía que había cambiado) o no se puede leer, el borrador queda.
   */
  borradorConocido?: BorradorConocido
}

/**
 * Con el tilde de factura el total lo arma el servidor con el IVA encima del neto: un `totalEsperado` que es el neto da 409
 * `TotalCambiado` (la venta no se graba), y se cotiza de nuevo antes de mandarla con el total del servidor.
 */
export const llevaIva = (alta: { conFactura?: boolean | null }): boolean => alta.conFactura === true

export interface DatosParaEncolar {
  /**
   * Con su `claveIdempotencia` (obligatoria): la misma venta es siempre la misma clave, y encolarla dos veces no la duplica.
   * Si ya se intentó (`yaSeIntento`) es el cuerpo que se mandó, con su `totalEsperado`.
   */
  alta: AltaVenta
  cliente: ClienteNombrable
  visto: LoQueVio
  /** El borrador que tenía la venta en el servidor, si tenía. */
  borradorId?: string
  /** Lo que se sabía de ese borrador (`VentaEnCola.borradorConocido`). */
  borradorConocido?: BorradorConocido
  /** El alta ya se intentó con esa clave: pudo haberse grabado, así que no pasa por la vista previa ni por Borradores. */
  yaSeIntento?: boolean
}

const claveDeCola = (usuarioId: string) => `ventas-sin-senal:${usuarioId}`
const oyentes = new Set<() => void>()

const PASOS: ReadonlySet<string> = new Set(['nueva', 'altaEnviada', 'creandoBorrador', 'borradorCreado'])
const TIPOS: ReadonlySet<string> = new Set(['esperando', 'enviada', 'enBorradores', 'revisar'])
const esObjeto = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)

/** Una entrada guardada que se puede mandar sin romper: con clave, cuerpo, y un estado que el envío sabe leer. */
const esVentaEnCola = (v: unknown): v is VentaEnCola => {
  if (!esObjeto(v) || typeof v.clave !== 'string' || !v.clave || typeof v.encoladaEn !== 'number') return false
  if (!esObjeto(v.alta) || !esObjeto(v.cliente) || !esObjeto(v.visto) || !esObjeto(v.estado)) return false
  if (typeof v.estado.tipo !== 'string' || !TIPOS.has(v.estado.tipo)) return false
  if (v.estado.tipo !== 'esperando') return true
  return typeof v.estado.intentos === 'number' && esObjeto(v.estado.fase) && PASOS.has(v.estado.fase.paso as string)
}

/** El texto guardado tal cual (para `useSyncExternalStore`: cambia solo si cambió la cola). */
export function textoDeCola(usuarioId: string | undefined): string | undefined {
  return usuarioId ? storage.getString(claveDeCola(usuarioId)) : undefined
}

export function parsearCola(texto: string | undefined): VentaEnCola[] {
  try {
    const lista: unknown = JSON.parse(texto ?? '[]')
    if (!Array.isArray(lista)) return []
    return lista.filter(esVentaEnCola).sort((a, b) => a.encoladaEn - b.encoladaEn)
  } catch {
    return []
  }
}

/** Las ventas del usuario, en el orden en que se encolaron. */
export function leerCola(usuarioId: string | undefined): VentaEnCola[] {
  return parsearCola(textoDeCola(usuarioId))
}

function escribir(usuarioId: string, lista: VentaEnCola[]): void {
  // Antes de pisar la cola, lo ilegible se respalda aparte y se avisa (una sola copia para todas las colas).
  respaldarLoRoto(claveDeCola(usuarioId), esVentaEnCola, 'Cola de ventas sin señal')
  storage.set(claveDeCola(usuarioId), JSON.stringify(lista))
  oyentes.forEach((o) => o())
}

/** Avisa cada cambio de cualquier cola. Devuelve cómo dejar de escuchar. */
export function suscribirCola(oyente: () => void): () => void {
  oyentes.add(oyente)
  return () => { oyentes.delete(oyente) }
}

/**
 * El aviso general cuenta las que salen solas. Sin `rutaConAvisoPropio`: el número de «Pendientes de enviar» suma las que esperan
 * revisión, y taparía el aviso también en `/ventas/nueva` y en el detalle, que no dicen nada.
 */
registrarColaEnDisco({
  nombre: 'ventas',
  suscribir: suscribirCola,
  contar: (usuarioId) => {
    const de = (tipo: EstadoEnCola['tipo']) => leerCola(usuarioId).filter((v) => v.estado.tipo === tipo).length
    return { salenSolas: de('esperando'), paraRevisar: de('revisar') }
  },
})

/**
 * Guarda la venta en el teléfono. La misma clave dos veces queda una sola vez (devuelve la que ya estaba).
 * Antes corre el esquema del contrato (X5, `errorDeAltaVenta`): una venta que el servidor rechazaría
 * por forma no se guarda; tira un Error con el mensaje para mostrarlo en la venta.
 */
export function encolarVenta(usuarioId: string, d: DatosParaEncolar, ahora = Date.now()): VentaEnCola {
  const lista = leerCola(usuarioId)
  const clave = d.alta.claveIdempotencia?.trim()
  if (!clave) throw new Error('La venta no tiene clave de idempotencia: sin ella un reintento podría grabarla dos veces.')
  const ya = lista.find((v) => v.clave === clave)
  if (ya) return ya
  const { totalEsperado: yaMandado, ...sinTotal } = d.alta
  const invalido = errorDeAltaVenta({ ...sinTotal, claveIdempotencia: clave })
  if (invalido) throw new Error(invalido)
  // El cuerpo en la cola es exactamente el que se mandó (o se va a mandar): con el total que vio la pantalla, y si no mandó
  // ninguno, el que vio el vendedor. Con factura ese neto da 409 TotalCambiado y se cotiza de nuevo (`enviar.ts`).
  const alta: AltaVenta = { ...d.alta, claveIdempotencia: clave, totalEsperado: yaMandado ?? totalVisto(d.visto) }
  const venta: VentaEnCola = {
    clave,
    alta,
    encoladaEn: ahora,
    cliente: d.cliente,
    visto: d.visto,
    estado: { tipo: 'esperando', fase: { paso: d.yaSeIntento ? 'altaEnviada' : 'nueva' }, intentos: 0 },
    ...(d.borradorId ? { borradorId: d.borradorId, ...(d.borradorConocido ? { borradorConocido: d.borradorConocido } : {}) } : {}),
  }
  escribir(usuarioId, [...lista, venta])
  return venta
}

/**
 * Cambia el estado de una venta (y lo deja guardado antes de seguir). `totalEsperado`: el total con IVA de una venta con factura,
 * que se guarda en el mismo paso que el cambio de fase, antes del POST que lo manda.
 */
export function cambiarEstado(usuarioId: string, clave: string, estado: EstadoEnCola, totalEsperado?: number): void {
  escribir(usuarioId, leerCola(usuarioId).map((v) => {
    if (v.clave !== clave) return v
    return totalEsperado === undefined ? { ...v, estado } : { ...v, estado, alta: { ...v.alta, totalEsperado } }
  }))
}

/** La venta se detuvo por el tope de intentos (no la rechazó el servidor) y se puede retomar. */
export const detenidaPorTope = (v: VentaEnCola): boolean =>
  v.estado.tipo === 'revisar' && esObjeto(v.estado.fase) && PASOS.has(v.estado.fase.paso as string)

/**
 * Retoma una venta detenida por el tope: vuelve a esperar desde el paso donde quedó, con la misma clave y desde cero
 * intentos. Una que rechazó el servidor (sin fase) no cambia: reintentarla daría el mismo rechazo.
 */
export function reintentarVenta(usuarioId: string, clave: string): void {
  const v = leerCola(usuarioId).find((x) => x.clave === clave)
  if (!v || !detenidaPorTope(v) || v.estado.tipo !== 'revisar' || !v.estado.fase) return
  cambiarEstado(usuarioId, clave, { tipo: 'esperando', fase: v.estado.fase, intentos: 0 })
}

/** El paso del envío donde está la venta: esperando, o detenida por el tope (se retoma desde ahí). */
const faseDe = (v: VentaEnCola): FaseEnvio | undefined =>
  v.estado.tipo === 'esperando' || v.estado.tipo === 'revisar' ? v.estado.fase : undefined

/** En minúsculas: el servidor puede mandar el Guid con otras mayúsculas. Lo guardado en el disco puede no ser un texto. */
export const esElBorrador = (ventaId: string) => (otro: unknown): boolean => typeof otro === 'string' && otro.toLowerCase() === ventaId.toLowerCase()

/**
 * La cola ya vendió ese borrador, o pudo venderlo (su alta salió y no se sabe si llegó): que el servidor lo haya cerrado quiere
 * decir eso. Una que rechazó el servidor, o que todavía no salió, no lo vendió.
 */
export function colaPudoVenderBorrador(cola: readonly VentaEnCola[], ventaId: string): boolean {
  const es = esElBorrador(ventaId)
  return cola.some((v) => (es(v.alta.borradorId) || es(v.borradorId)) && (
    v.estado.tipo === 'enviada' || faseDe(v)?.paso === 'altaEnviada' || (v.estado.tipo === 'revisar' && v.estado.ventaId !== undefined)))
}

/**
 * La cola necesita ese borrador: es el de una venta que todavía no se grabó, lo creó para una venta que cambió de precio, o puede estar creándolo ahora (todavía sin
 * id: cualquiera puede ser). Quien borre borradores solo pregunta acá antes.
 */
export function colaReservaBorrador(cola: readonly VentaEnCola[], ventaId: string): boolean {
  const es = esElBorrador(ventaId)
  return cola.some((v) => {
    const fase = faseDe(v)
    if (fase?.paso === 'creandoBorrador') return true
    if ((v.estado.tipo === 'esperando' || v.estado.tipo === 'revisar') && es(v.borradorId)) return true
    return (fase?.paso === 'borradorCreado' && es(fase.ventaId)) || (v.estado.tipo === 'enBorradores' && es(v.estado.ventaId))
  })
}

/** Saca una venta que el vendedor ya revisó (para revisar o en Borradores). Las que esperan no se sacan acá. */
export function quitarDeCola(usuarioId: string, clave: string): void {
  escribir(usuarioId, leerCola(usuarioId).filter((v) => v.clave !== clave || v.estado.tipo === 'esperando'))
}

/** El borrador de una venta ya enviada que todavía hay que borrar en el servidor. */
export const borradorPendiente = (v: VentaEnCola): string | undefined =>
  v.estado.tipo === 'enviada' && typeof v.borradorId === 'string' && v.borradorId ? v.borradorId : undefined

/** Su borrador ya no está en el servidor, o cambió y dejó de ser de esta venta: no lo recuerda más. */
export function olvidarBorrador(usuarioId: string, clave: string): void {
  escribir(usuarioId, leerCola(usuarioId).map((v) => {
    if (v.clave !== clave) return v
    const { borradorId: _, borradorConocido: __, ...resto } = v
    return resto
  }))
}

/**
 * "Mis ventas de hoy": las enviadas y las que quedaron en Borradores de otro día argentino se borran. Una enviada con su
 * borrador todavía por borrar espera: es lo único que sabe cuál era.
 */
export function limpiarEnviadasViejas(usuarioId: string, ahora = Date.now()): void {
  const hoy = diaArgentina(ahora)
  const lista = leerCola(usuarioId)
  const quedan = lista.filter((v) =>
    (v.estado.tipo !== 'enviada' && v.estado.tipo !== 'enBorradores') || !!borradorPendiente(v) || diaArgentina(v.encoladaEn) === hoy)
  if (quedan.length !== lista.length) escribir(usuarioId, quedan)
}

/**
 * Las que quedaron en Borradores y ya no están (el vendedor las confirmó o las descartó) salen de la cola.
 * `vigentes`: los ids de los borradores que el servidor todavía tiene.
 */
export function limpiarBorradoresResueltos(usuarioId: string, vigentes: readonly string[]): void {
  const lista = leerCola(usuarioId)
  const quedan = lista.filter((v) => v.estado.tipo !== 'enBorradores' || vigentes.includes(v.estado.ventaId))
  if (quedan.length !== lista.length) escribir(usuarioId, quedan)
}
