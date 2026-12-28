import type { ForwardColors } from '@/libs/theme'

/**
 * La única marca de "ya hecho" (S8): el segundo verde (`hechoFill`) con letra o tilde en `onHecho`. Quien la usa pone además un tilde o la
 * palabra: el color nunca va solo. Lo que toca ahora se marca con `fondoElegido`, nunca con esta.
 */
export function marcaDeHecho(c: ForwardColors) {
  return { fondo: c.hechoFill, tinta: c.onHecho }
}
