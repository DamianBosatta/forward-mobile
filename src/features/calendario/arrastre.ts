import type { EventoCalendario } from '@/libs/api-client/calendario'
import { CATALOGO_DE_ERRORES } from '@/libs/api-client/generated/codigos-error'

/** Dónde está cada día, medido desde el borde de arriba de la semana. */
export interface ZonaDeDia {
  fecha: string
  top: number
  alto: number
}

export const diaBajoElDedo = (zonas: ZonaDeDia[], y: number) =>
  zonas.find((z) => y >= z.top && y < z.top + z.alto)?.fecha ?? null

/** Soltar fuera de un día o en el mismo no hace nada; un día pasado no recibe. */
export function resultadoDeSoltar(origen: string, destino: string | null, hoy: string): 'nada' | 'pasado' | 'mover' {
  if (!destino || destino === origen) return 'nada'
  return destino < hoy ? 'pasado' : 'mover'
}

const BORDE = 80
const PASO_MAXIMO = 14

/** Cuánto corre la lista por cuadro cuando el dedo está cerca de un borde (0: nada). */
export function velocidadDeBorde(y: number, arriba: number, abajo: number): number {
  const cuanto = (distancia: number) => Math.ceil((PASO_MAXIMO * (BORDE - Math.max(0, distancia))) / BORDE)
  if (y < arriba + BORDE) return -cuanto(y - arriba)
  if (y > abajo - BORDE) return cuanto(abajo - y)
  return 0
}

/** Por qué no se levanta: el mismo texto que la web. `null`: se mueve, o el servidor no dijo por qué. */
export function motivoParaNoMover(e: EventoCalendario): string | null {
  if (e.puedeMover) return null
  switch (e.motivoNoSeMueve) {
    case 'Hecha': return CATALOGO_DE_ERRORES.TareaHechaNoSeReprograma.mensaje
    case 'EnViaje': return CATALOGO_DE_ERRORES.TareaEnUnViaje.mensaje
    case 'SinPermiso': return e.tipoTarea ? 'No podés modificar esta tarea.' : 'No podés modificar este evento.'
    case 'Automatico':
      if (e.tipo === 'VencimientoCompra') return 'Esta fecha viene de la compra: se cambia desde Compras.'
      if (e.tipo === 'ChequeEmitido' || e.tipo === 'ChequeRecibido') return 'Esta fecha viene del cheque: se cambia desde Cheques.'
      return 'Esta fecha viene de otra pantalla: se cambia desde ahí.'
    default: return null
  }
}
