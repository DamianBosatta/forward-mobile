import { crearColaDeLecturas, type LecturaEnCola } from './colaDeLecturas'

/**
 * Posiciones del viaje que todavía no salieron (S5): salen en lotes (`enviarPosiciones`). Mismo patrón que
 * `cola/colaConsola.ts`, pero en su propia clave: esa cola muestra cada acción al chofer, una por parada, y descarta
 * al leer lo que no sea una entrega o un "no entregué".
 */
const cola = crearColaDeLecturas('posiciones-viaje', 'hojaDeRutaId')

export type PosicionEnCola = LecturaEnCola<'hojaDeRutaId'>

export const textoDePosiciones = cola.texto
export const leerPosiciones = cola.leer
export const suscribirPosiciones = cola.suscribir
export const encolarPosiciones = cola.encolar
export const quitarPosiciones = cola.quitar
export const descartarPosicionesDelViaje = cola.descartar
