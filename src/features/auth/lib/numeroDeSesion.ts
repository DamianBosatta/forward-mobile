/**
 * Which session of this phone is open, as a number that changes every time one is closed (`cerrarSesion.ts`, the only one
 * that moves it). The API client compares it: what started under another number belongs to a closed session, so a late
 * refresh answer is ignored and its requests fail instead of going out as the next person. No imports on purpose: the
 * client (core) reads it.
 */
let numero = 0

export const numeroDeSesion = (): number => numero

export const darPorTerminadaLaSesion = (): void => { numero += 1 }
