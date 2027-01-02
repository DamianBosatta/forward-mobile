import { borrarBorrador, leerBorrador } from '@/core/borradores/almacen'
import { seEditaAca } from '@/core/realtime/ventaEnEdicion'
import type { TipoDocumento } from '@/features/clientes/components/SeleccionarClienteSheet'
import { useAuthStore } from '@/core/auth/store/auth.store'
import { colaPudoVenderBorrador, leerCola } from '@/features/venta-sin-senal/lib/cola'
import { descartarClaveDeVenta, ventaDelBorrador } from './claveDeVenta'

/** Puntero al borrador de la venta que quedó a medias en el servidor (por usuario): al volver a la pantalla se retoma. */
export const CLAVE_VENTA_EN_CURSO = 'venta:en-curso'
export interface VentaEnCurso { ventaId: string; tipo: TipoDocumento }

/**
 * Los borradores que alguna venta de este teléfono usó desde que se abrió la app; `true` mientras su pantalla lo tiene.
 * En minúsculas: el servidor puede mandar el Guid con otras mayúsculas.
 */
const usados = new Map<string, boolean>()

/** Una venta tomó este borrador (nació para ella o se retomó). Devuelve cómo soltarlo. */
export function usarBorrador(ventaId: string): () => void {
  const id = ventaId.toLowerCase()
  usados.set(id, true)
  return () => { usados.set(id, false) }
}

/** Alguna venta ya lo usó: pudo haberle cargado productos, así que no es «el vacío que nadie tomó». */
export const seUsoElBorrador = (ventaId: string): boolean => usados.has(ventaId.toLowerCase())

/** El puntero de la venta a medias es a este borrador. */
const esLaVentaEnCurso = (ventaId: string): boolean =>
  leerBorrador<VentaEnCurso>(CLAVE_VENTA_EN_CURSO)?.valor.ventaId?.toLowerCase() === ventaId.toLowerCase()

/** El borrador es de la venta en curso de este teléfono: abierta en pantalla, editándose, o a medias para retomarla. */
export function borradorEnUso(ventaId: string): boolean {
  const id = ventaId.toLowerCase()
  return usados.get(id) === true || seEditaAca(id) || esLaVentaEnCurso(id)
}

/** Este borrador ya no existe para el vendedor: si era la venta a medias, no se retoma. El puntero a otro queda. */
export function olvidarVentaEnCurso(ventaId: string): void {
  if (esLaVentaEnCurso(ventaId)) borrarBorrador(CLAVE_VENTA_EN_CURSO)
}

const descartandose = new Set<string>()
/** El vendedor lo está descartando ahora: un guardado que rebota mientras tanto no crea otro en su lugar. */
export const seEstaDescartando = (ventaId: string): boolean => descartandose.has(ventaId.toLowerCase())

/** Descarta un borrador a pedido del vendedor, dejándolo anotado mientras dura. */
export async function descartarAPedido(ventaId: string, descartar: (ventaId: string) => Promise<unknown>): Promise<void> {
  const id = ventaId.toLowerCase()
  descartandose.add(id)
  try {
    await descartar(ventaId)
  } finally {
    descartandose.delete(id)
  }
}

const convertidos = new Set<string>()
/** El servidor dijo que la venta de este borrador existe: nada de lo cargado en él se puede vender de nuevo en otro borrador. */
export const marcarConvertido = (ventaId: string): void => { convertidos.add(ventaId.toLowerCase()) }
/** Este borrador ya es una venta, o la cola de este teléfono pudo haberlo vendido. */
export const pudoVenderse = (ventaId: string): boolean =>
  convertidos.has(ventaId.toLowerCase()) || colaPudoVenderBorrador(leerCola(useAuthStore.getState().user?.id), ventaId)

const oyentesDelDescarte = new Set<(ventaId: string) => void>()
/** Avisa cuando se descartó un borrador desde la lista (el id, en minúsculas); devuelve cómo dejar de escuchar. */
export function suscribirDescarte(oyente: (ventaId: string) => void): () => void {
  oyentesDelDescarte.add(oyente)
  return () => { oyentesDelDescarte.delete(oyente) }
}

/**
 * Descartar desde la lista de Borradores: recién cuando el servidor lo descartó, se olvida como venta en curso (y su clave) y lo
 * suelta la «Nueva venta» que haya quedado montada con él. Si falla, todo queda como estaba.
 */
export async function descartarDeLaLista(ventaId: string, descartar: (ventaId: string) => Promise<unknown>): Promise<void> {
  await descartarAPedido(ventaId, descartar)
  olvidarVentaEnCurso(ventaId)
  descartarClaveDeVenta(ventaDelBorrador(ventaId))
  for (const oyente of [...oyentesDelDescarte]) oyente(ventaId.toLowerCase())
}

/** Una creación de borrador sin terminar. `vigente`: la venta que lo pidió lo sigue esperando. */
interface Creacion { clave: string; vigente: () => boolean }
const creaciones = new Set<Creacion>()

/** Anota una creación de borrador en vuelo; devuelve cómo borrarla al terminar. */
export function anotarCreacion(clave: string, vigente: () => boolean): () => void {
  const creacion: Creacion = { clave, vigente }
  creaciones.add(creacion)
  return () => { creaciones.delete(creacion) }
}

/** Una venta espera un borrador igual (sin `clave`, cualquiera): el servidor puede devolverle la misma fila (misma clave de idempotencia). */
export const hayCreacionVigente = (clave?: string): boolean =>
  [...creaciones].some((c) => (clave === undefined || c.clave === clave) && c.vigente())
