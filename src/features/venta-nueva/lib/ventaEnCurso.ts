import { leerBorrador } from '@/core/borradores/almacen'
import { seEditaAca } from '@/core/realtime/ventaEnEdicion'
import type { TipoDocumento } from '@/features/clientes/components/SeleccionarClienteSheet'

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

/** El borrador es de la venta en curso de este teléfono: abierta en pantalla, editándose, o a medias para retomarla. */
export function borradorEnUso(ventaId: string): boolean {
  const id = ventaId.toLowerCase()
  return usados.get(id) === true || seEditaAca(id)
    || leerBorrador<VentaEnCurso>(CLAVE_VENTA_EN_CURSO)?.valor.ventaId?.toLowerCase() === id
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
