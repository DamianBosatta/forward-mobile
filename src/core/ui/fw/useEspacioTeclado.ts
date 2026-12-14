import { useCallback, useEffect, useRef, useState } from 'react'
import type { ViewInstance } from 'react-native'
import { useTeclado } from '@/core/utils/useTecladoVisible'
import { espacioBajoTeclado } from './espacioTeclado'

/**
 * Espacio que el teclado le tapa al contenedor de `ref` (0 con el teclado cerrado).
 * Se re-mide en cada cambio de layout: en Android la ventana puede achicarse después del evento.
 * Solo JS: sirve por OTA. Pasale `ref` y `onLayout` al View que llega hasta abajo de la pantalla o del Modal.
 */
export function useEspacioTeclado() {
  const teclado = useTeclado()
  const ref = useRef<ViewInstance>(null)
  const [espacio, setEspacio] = useState(0)

  const medir = useCallback(() => {
    if (!teclado.visible) { setEspacio(0); return }
    // `measure` (pageY) y no `measureInWindow`: en Android éste resta la barra de estado fuera de un Modal
    // translúcido y queda en otro sistema de coordenadas que `screenY` del teclado (medido: 144 px de error).
    ref.current?.measure((_x, _y, _w, h, _pageX, pageY) => {
      setEspacio(espacioBajoTeclado({ tecladoAbierto: true, tecladoArriba: teclado.arriba, pieAbajo: pageY + h }))
    })
  }, [teclado.visible, teclado.arriba])

  useEffect(medir, [medir])
  return { ref, onLayout: medir, tecladoAbierto: teclado.visible, espacio }
}

/** Props de toda lista o formulario que se desplaza con campos de texto: el teclado se cierra al arrastrar y los toques no se pierden. */
export const PROPS_TECLADO_LISTA = {
  keyboardDismissMode: 'on-drag',
  keyboardShouldPersistTaps: 'handled',
} as const

/**
 * Relleno inferior de una lista o ScrollView para que el último renglón quede sobre el teclado.
 * Pasale `ref` y `onLayout` al View que llega hasta abajo de la pantalla (el que contiene la lista) y `relleno` al
 * `paddingBottom` de su `contentContainerStyle`. Con el teclado cerrado `relleno` es `base`.
 */
export function useRellenoTeclado(base = 0) {
  const { ref, onLayout, tecladoAbierto, espacio } = useEspacioTeclado()
  return { ref, onLayout, tecladoAbierto, relleno: base + espacio }
}
