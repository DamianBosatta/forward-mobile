import { useCallback, useRef } from 'react'
import { useFocusEffect } from 'expo-router/react-navigation'
import { useParadaPedida } from './paradaPedida.store'

/**
 * Opens on the trip the stop the arrival notice asked for, once. Only on the focused screen: the driver's home and the
 * console are the same one and both can be mounted.
 */
export function AbreParadaPedida({ hojaId, onAbrir }: { hojaId: string; onAbrir: (paradaId: string) => void }) {
  const pedida = useParadaPedida((s) => s.pedida)
  const abrir = useRef(onAbrir)
  abrir.current = onAbrir
  useFocusEffect(useCallback(() => {
    if (pedida?.hojaId !== hojaId) return
    useParadaPedida.getState().olvidar()
    abrir.current(pedida.paradaId)
  }, [pedida, hojaId]))
  return null
}
