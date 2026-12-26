import type { ForwardColors } from '@/libs/theme'

/**
 * La única marca de "ya hecho" (S8): verde de "bien" con el texto de estado. Quien la usa pone además un tilde o la
 * palabra: el color nunca va solo. Lo que toca ahora se marca con `fondoElegido`, nunca con esta.
 */
export function marcaDeHecho(c: ForwardColors) {
  return { fondo: c.success, tinta: c.onState }
}
