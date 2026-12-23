import { crearColaDeLecturas, type LecturaEnCola } from '@/features/logistica/gps/colaDeLecturas'

export type PuntoEnCola = LecturaEnCola<'jornadaId'>

/** Puntos de la jornada que todavía no salieron: en su propia clave, aparte de los del viaje del chofer. */
export const colaPuntos = crearColaDeLecturas('puntos-jornada', 'jornadaId')
