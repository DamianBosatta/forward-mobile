import type { EstadoEnVivo } from '../contrato'

/**
 * Hasta cuándo pidió el servidor lecturas más seguidas, y cuándo se le preguntó. Vive solo en memoria: no se guarda, no
 * se muestra y no se escribe en ningún log.
 */
let vigente: { jornadaId: string; hasta: number } | null = null
let consultada: { jornadaId: string; en: number } | null = null

export function anotarEnVivo(jornadaId: string, { enVivoHasta }: Pick<EstadoEnVivo, 'enVivoHasta'>, ahora = Date.now()): void {
  const hasta = enVivoHasta ? Date.parse(enVivoHasta) : NaN
  vigente = Number.isFinite(hasta) ? { jornadaId, hasta } : null
  consultada = { jornadaId, en: ahora }
}

export const estaEnVivo = (jornadaId: string, ahora = Date.now()) => vigente?.jornadaId === jornadaId && ahora < vigente.hasta

/** Cuánto pasó desde la última respuesta del servidor para esa jornada, en ms. */
export const desdeLaConsulta = (jornadaId: string, ahora = Date.now()) =>
  consultada?.jornadaId === jornadaId ? ahora - consultada.en : Infinity

export function olvidarEnVivo(): void {
  vigente = null
  consultada = null
}
