import type { RefObject } from 'react'
import type { ViewInstance } from 'react-native'

/** Posición y alto en la ventana, con `measure` y no `measureInWindow` (ver `useEspacioTeclado`). Aparte para que los tests den medidas. */
export function medir(ref: RefObject<ViewInstance | null>, listo: (y: number, alto: number) => void) {
  ref.current?.measure((_x, _y, _ancho, alto, _pageX, pageY) => listo(pageY, alto))
}
