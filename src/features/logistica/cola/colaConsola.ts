import { registrarColaEnDisco } from '@/core/offline/colasEnDisco'
import { storage } from '@/core/utils/storage'
import { respaldarLoRoto } from '@/core/storage/respaldarLoRoto'
import type { components } from '@/libs/api-client/generated/schema'
import type { CuerpoEntregaParada } from '@/libs/api-client/logistica'
import type { CuerpoCobroParada, CuerpoNoCobroParada } from '@/features/cobros/paradaCobro'
import { borrarFotoPendiente } from './fotoPendiente'

/**
 * Consola del chofer sin señal (lámina chofer-01-viaje--sin-senal): lo que el chofer reporta sin conexión
 * (entrega con su cobro y devolución, o "No pude entregar") queda en el teléfono y sale solo cuando vuelve la señal
 * (`enviarPendientesConsola`). Una cola por usuario en el MMKV cifrado, como la de ventas sin señal: cerrar sesión no la
 * borra y otro usuario del mismo teléfono no la ve ni la manda.
 */

/** Lo que viaja en `POST hojas-ruta/{id}/reportar-parada` cuando no se pudo entregar. */
export interface CuerpoNoEntrega {
  entregado: false
  motivoRechazo?: string
  observaciones?: string
  evidenciaUrl?: string
  /** La misma en cada reintento: con ella el servidor aplica el aviso una sola vez. */
  claveIdempotencia?: string
}

/** Body of `POST …/paradas/{id}/posponer` and `…/paradas-cobro/{id}/posponer`: both fields always travel. */
export type CuerpoPosponer = { [K in keyof components['schemas']['PosponerParadaCommand']]-?: string }

/** Bodies of `POST …/llegadas` and `…/llegadas/deshacer`: every field always travels. */
export interface CuerpoLlegada { paradaIds: string[]; llegoEn: string }
export type CuerpoDeshacerLlegada = Pick<CuerpoLlegada, 'paradaIds'>

interface Comun {
  /** Identifica la acción en la cola. En una entrega es su `claveIdempotencia` (D2): la misma entrega es siempre la misma clave. */
  clave: string
  hojaDeRutaId: string
  paradaId: string
  clienteNombre: string
}

export type DatosAccion =
  /**
   * `cobrado` y `conDevolucion` solo sirven para decirlo en la lista ("entrega, cobro, devolución").
   * `fotoRemitoPendiente` (MR-05): la foto del remito sacada sin señal, guardada en el teléfono (`fotoPendiente`). Se sube
   * antes de mandar la entrega y su URL queda en `cuerpo.evidenciaUrl`; el archivo se borra cuando la acción sale de la cola.
   */
  | (Comun & { tipo: 'entrega'; cuerpo: CuerpoEntregaParada; cobrado: number; conDevolucion: boolean; fotoRemitoPendiente?: string })
  | (Comun & { tipo: 'noEntrega'; cuerpo: CuerpoNoEntrega })
  /** Parada de solo cobro: `paradaId` es la `paradaCobroId`, `clave` la `claveIdempotencia` del cobro. `cobrado` solo sirve para la lista. */
  | (Comun & { tipo: 'cobroParada'; cuerpo: CuerpoCobroParada; cobrado: number })
  /** "No cobré": el servidor no pide clave (mismo motivo = 200), la cola usa `no-cobrada:{paradaCobroId}` para no duplicarla. */
  | (Comun & { tipo: 'noCobroParada'; cuerpo: CuerpoNoCobroParada })
  /**
   * "Volver más tarde": tells the office the driver passed by and will return. It resolves nothing (`resuelveParada`).
   * `deCobro`: `paradaId` is a `paradaCobroId`. The body is sent as stored: `pasoEn` is part of the key's fingerprint.
   */
  | (Comun & { tipo: 'posponer'; deCobro: boolean; cuerpo: CuerpoPosponer })
  /**
   * "¡Llegué!" and its "Deshacer". They resolve nothing. `paradaId` is the first stop of the visit; the body has them all,
   * deliveries, collections or suppliers. `llegoEn` is the time of the tap.
   */
  | (Comun & { tipo: 'llegada'; cuerpo: CuerpoLlegada })
  | (Comun & { tipo: 'deshacerLlegada'; cuerpo: CuerpoDeshacerLlegada })

export type EstadoAccion =
  /**
   * `intentos`: todos los fallos transitorios. `fallosDelTope`: solo los que cuentan para `TOPE_DE_INTENTOS`
   * (`fallosDelTopeTras`); falta en las colas guardadas por la versión anterior y vale cero.
   */
  | { tipo: 'esperando'; intentos: number; fallosDelTope?: number }
  /** El servidor la rechazó: no se reintenta sola; la revisa la oficina o el chofer con este mensaje. */
  | { tipo: 'revisar'; mensaje: string }

export type AccionEnCola = DatosAccion & { encoladaEn: number; estado: EstadoAccion }

/**
 * Does this action resolve its stop? A postponement, an arrival and its undo do not. Whoever asks "is there something
 * queued?" to block closing the trip or say "Guardado sin señal" asks this first.
 */
export const resuelveParada = (a: Pick<DatosAccion, 'tipo'>): boolean => familia(a.tipo) !== 'visita'

const claveDeCola = (usuarioId: string) => `consola-sin-senal:${usuarioId}`
const oyentes = new Set<() => void>()

/** The types this version knows how to send. Adding one keeps the queues already saved on the phones readable. */
const TIPOS: readonly unknown[] = ['entrega', 'noEntrega', 'cobroParada', 'noCobroParada', 'posponer', 'llegada', 'deshacerLlegada'] satisfies DatosAccion['tipo'][]

const esObjeto = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)

/** An arrival without its stops cannot be sent, ordered or shown. */
const esCuerpoDeLlegada = (tipo: unknown, cuerpo: Record<string, unknown>) =>
  (tipo !== 'llegada' && tipo !== 'deshacerLlegada')
  || (Array.isArray(cuerpo.paradaIds) && cuerpo.paradaIds.every((id) => typeof id === 'string')
    && (tipo === 'deshacerLlegada' || typeof cuerpo.llegoEn === 'string'))

/** Una entrada guardada que se puede mandar sin romper. */
const esAccion = (v: unknown): v is AccionEnCola =>
  esObjeto(v) && typeof v.clave === 'string' && !!v.clave && typeof v.encoladaEn === 'number'
  && typeof v.hojaDeRutaId === 'string' && typeof v.paradaId === 'string'
  && TIPOS.includes(v.tipo) && esObjeto(v.cuerpo) && esCuerpoDeLlegada(v.tipo, v.cuerpo)
  && esObjeto(v.estado) && (v.estado.tipo === 'revisar' || (v.estado.tipo === 'esperando' && typeof v.estado.intentos === 'number'))
  && (v.fotoRemitoPendiente === undefined || typeof v.fotoRemitoPendiente === 'string')

const fotoDe = (a: AccionEnCola): string | undefined => (a.tipo === 'entrega' ? a.fotoRemitoPendiente : undefined)

/** El texto guardado tal cual (para `useSyncExternalStore`: cambia solo si cambió la cola). */
export function textoDeCola(usuarioId: string | undefined): string | undefined {
  return usuarioId ? storage.getString(claveDeCola(usuarioId)) : undefined
}

export function parsearCola(texto: string | undefined): AccionEnCola[] {
  try {
    const lista: unknown = JSON.parse(texto ?? '[]')
    if (!Array.isArray(lista)) return []
    return lista.filter(esAccion).sort((a, b) => a.encoladaEn - b.encoladaEn)
  } catch {
    return []
  }
}

/** Las acciones del usuario, en el orden en que se hicieron. */
export const leerCola = (usuarioId: string | undefined): AccionEnCola[] => parsearCola(textoDeCola(usuarioId))

function escribir(usuarioId: string, lista: AccionEnCola[]): void {
  const antes = leerCola(usuarioId)
  // What cannot be read is backed up before it is overwritten (MF-02); its photos stay, `antes` only has valid actions.
  respaldarLoRoto(claveDeCola(usuarioId), esAccion, 'Cola de la consola sin señal')
  storage.set(claveDeCola(usuarioId), JSON.stringify(lista))
  // A photo waiting on the phone leaves with its action (sent, already recorded, discarded or replaced): MR-05.
  const siguen = new Set(lista.map(fotoDe))
  for (const foto of antes.map(fotoDe)) if (foto && !siguen.has(foto)) void borrarFotoPendiente(foto)
  oyentes.forEach((o) => o())
}

/** Avisa cada cambio de cualquier cola. Devuelve cómo dejar de escuchar. */
export function suscribirCola(oyente: () => void): () => void {
  oyentes.add(oyente)
  return () => { oyentes.delete(oyente) }
}

/** El aviso general cuenta las que esperan, salvo en la consola: su píldora ya lo dice. */
registrarColaEnDisco({
  nombre: 'consola',
  rutaConAvisoPropio: '/logistica/consola',
  suscribir: suscribirCola,
  contar: (usuarioId) => {
    const acciones = leerCola(usuarioId)
    const salenSolas = acciones.filter((a) => a.estado.tipo === 'esperando').length
    return { salenSolas, paraRevisar: acciones.length - salenSolas }
  },
})

/**
 * An entrega and its aviso resolve the same stop; a cobro and a "No cobré" resolve the same collection stop. A
 * postponement and an arrival are the visit: they never replace what was left for review, nor are they replaced.
 */
const FAMILIA = {
  entrega: 'entrega', noEntrega: 'entrega', cobroParada: 'cobro', noCobroParada: 'cobro',
  posponer: 'visita', llegada: 'visita', deshacerLlegada: 'visita',
} as const satisfies Record<DatosAccion['tipo'], string>
const familia = (tipo: DatosAccion['tipo']) => FAMILIA[tipo]

type Parada = Pick<DatosAccion, 'tipo' | 'hojaDeRutaId' | 'paradaId'>

/** An action left for review for that same stop (same trip, same id and same family). */
const esRevisarDe = (p: Parada) => (a: AccionEnCola) =>
  a.estado.tipo === 'revisar' && a.hojaDeRutaId === p.hojaDeRutaId && a.paradaId === p.paradaId && familia(a.tipo) === familia(p.tipo)

/**
 * Stores the action on the phone. The same key twice is kept once (returns the one already there): a waiting action
 * does not change, because it may be on its way. A new report for a stop left for review replaces it (RED-09): with
 * the same key it waits again with the new body and time (the server applies a key only once); with another key
 * (the previous one was spent or expired), the review item is dropped.
 */
export function encolarAccion(usuarioId: string, d: DatosAccion, ahora = Date.now()): AccionEnCola {
  const lista = leerCola(usuarioId)
  const ya = lista.find((a) => a.clave === d.clave)
  if (ya && ya.estado.tipo !== 'revisar') return ya
  const accion: AccionEnCola = { ...d, encoladaEn: ahora, estado: { tipo: 'esperando', intentos: 0 } }
  const reemplazada = esRevisarDe(d)
  escribir(usuarioId, [...lista.filter((a) => a.clave !== d.clave && !reemplazada(a)), accion])
  return accion
}

/**
 * The server already has that stop resolved (reported online, or already recorded): whatever of it was left for review
 * is stale and must not block closing the trip. Waiting actions are left alone: they may be on their way.
 */
export function olvidarRevisarDeParada(usuarioId: string, p: Parada): void {
  const lista = leerCola(usuarioId)
  const quedan = lista.filter((a) => !esRevisarDe(p)(a))
  if (quedan.length !== lista.length) escribir(usuarioId, quedan)
}

/**
 * The remito photo of a queued delivery is already uploaded (MR-05): its URL goes into the body and is kept before the
 * delivery is sent, so a retry does not upload it again and sends the same body with the same key.
 */
export function fijarFotoSubida(usuarioId: string, clave: string, url: string): void {
  escribir(usuarioId, leerCola(usuarioId).map((a) =>
    (a.clave === clave && a.tipo === 'entrega' ? { ...a, cuerpo: { ...a.cuerpo, evidenciaUrl: url } } : a)))
}

/** Cambia el estado de una acción (y lo deja guardado antes de seguir). */
export function cambiarEstado(usuarioId: string, clave: string, estado: EstadoAccion): void {
  escribir(usuarioId, leerCola(usuarioId).map((a) => (a.clave === clave ? { ...a, estado } : a)))
}

/**
 * "Reintentar" de una acción para revisar: vuelve a esperar, desde cero intentos, con la misma clave y el mismo cuerpo
 * (el servidor la aplica una sola vez). Una que ya espera no cambia.
 */
export function reintentarAccion(usuarioId: string, clave: string): void {
  if (leerCola(usuarioId).some((a) => a.clave === clave && a.estado.tipo === 'revisar')) {
    cambiarEstado(usuarioId, clave, { tipo: 'esperando', intentos: 0 })
  }
}

/**
 * "Descartar" de una acción para revisar: la saca solo del teléfono. No llama al servidor ni anula nada que ya esté
 * registrado allá. Una que espera no se descarta: podría estar saliendo en este momento.
 */
export function descartarAccion(usuarioId: string, clave: string): void {
  if (leerCola(usuarioId).some((a) => a.clave === clave && a.estado.tipo === 'revisar')) quitarDeCola(usuarioId, clave)
}

/** Saca una acción que ya salió (o que el chofer resolvió). */
export function quitarDeCola(usuarioId: string, clave: string): void {
  const lista = leerCola(usuarioId)
  const quedan = lista.filter((a) => a.clave !== clave)
  if (quedan.length !== lista.length) escribir(usuarioId, quedan)
}
