import { useCallback } from 'react'
import { useDescartarAvisos as useDescartarMutation } from '@/libs/api-client/notificaciones'
import { avisar } from '@/core/avisos/avisar'

/** Título del diálogo: si hay más avisos que los cargados, se dice "todos tus avisos" (el servidor descarta todos). */
export const tituloDescartarTodas = (cargados: number, hayMas: boolean): string =>
  hayMas ? '¿Descartar todos tus avisos?' : cargados === 1 ? '¿Descartar tu aviso?' : `¿Descartar tus ${cargados} avisos?`

/**
 * Descartar avisos (cruz de cada aviso y "Descartar todas"). La cruz manda el id; "Descartar todas" pide
 * confirmar y no manda ids, así el servidor descarta todos los del usuario. Lo usan la bandeja y el panel de tablet.
 */
export function useDescartarAvisos() {
  const descartar = useDescartarMutation()
  const { mutate } = descartar
  const uno = useCallback((id: string) => mutate([id]), [mutate])
  const todas = useCallback((cargados: number, hayMas: boolean) => {
    avisar(tituloDescartarTodas(cargados, hayMas), 'No los vas a volver a ver en la app ni en la web.', [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Descartar', style: 'destructive', onPress: () => mutate(undefined) },
    ])
  }, [mutate])
  return { uno, todas, descartar }
}
