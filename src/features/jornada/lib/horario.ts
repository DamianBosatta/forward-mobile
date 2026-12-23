import { msHastaProximaMedianocheArgentina } from '@/core/utils/fecha'

const MINUTO_MS = 60_000
const HORA_MS = 60 * MINUTO_MS
const HORA_DE_CIERRE = 21

/** El instante de una hora de pared argentina en el mismo día que `ms`. */
const aLasDelDia = (ms: number, hora: number, minuto = 0) =>
  ms + msHastaProximaMedianocheArgentina(ms) - (24 - hora) * HORA_MS + minuto * MINUTO_MS

/**
 * A qué hora se cierra sola una jornada (S3): 21:00 del día en que empezó; empezada a las 21:00 o después, a la
 * medianoche. La misma regla que el servidor: el teléfono la necesita para cortar el registro sin señal.
 */
export function cierreAutomaticoDe(iniciadaEn: number): number {
  const alas21 = aLasDelDia(iniciadaEn, HORA_DE_CIERRE)
  return iniciadaEn < alas21 ? alas21 : iniciadaEn + msHastaProximaMedianocheArgentina(iniciadaEn)
}

/** Cuándo avisar que la jornada sigue abierta; null si esa hora ya pasó al empezar o no entra antes del cierre. */
export function recordatorioDe(iniciadaEn: number, cierreAutomaticoEl: number, horaRecordatorio: string): number | null {
  const m = /^([01]?\d|2[0-3]):([0-5]\d)/.exec(horaRecordatorio)
  if (!m) return null
  const cuando = aLasDelDia(iniciadaEn, Number(m[1]), Number(m[2]))
  return cuando > iniciadaEn && cuando < cierreAutomaticoEl ? cuando : null
}

/** "9 h 28 min", "45 min", "2 h". */
export function textoDeDuracion(ms: number): string {
  const minutos = Math.max(0, Math.floor(ms / MINUTO_MS))
  const [h, min] = [Math.floor(minutos / 60), minutos % 60]
  if (h === 0) return `${min} min`
  return min === 0 ? `${h} h` : `${h} h ${min} min`
}
