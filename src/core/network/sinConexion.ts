import { useSyncExternalStore } from 'react'
import { onlineManager, type FetchStatus } from '@tanstack/react-query'
import { esFallaDeRed } from '@/core/api/errores'

/** La misma señal que usa el aviso de sin conexión de la app (onlineManager de React Query). */
export function useEnLinea(): boolean {
  return useSyncExternalStore(
    (cb) => onlineManager.subscribe(cb),
    () => onlineManager.isOnline(),
  )
}

/**
 * Sin red, React Query deja la consulta en pausa: no hay datos, ni carga, ni error. Sin nada guardado eso
 * es "sin conexión", no "vacío". Con datos guardados, la lista los muestra (y el aviso de arriba avisa).
 */
export function useSinConexionSinDatos(q: { data?: unknown; fetchStatus: FetchStatus }): boolean {
  const enLinea = useEnLinea()
  return q.data === undefined && (!enLinea || q.fetchStatus === 'paused')
}

/** La consulta no llegó a salir por falta de red y no hay nada guardado: ni carga, ni error, ni "vacío". */
export function enPausaSinDatos(q: { data?: unknown; fetchStatus?: string }): boolean {
  return q.data === undefined && q.fetchStatus === 'paused'
}

/** Para una ficha o detalle: sin nada guardado, no tener red o que el pedido no haya llegado es "sin conexión". */
export function useSinSenalParaAbrir(q: { data?: unknown; fetchStatus: FetchStatus; error: unknown }): boolean {
  const sinRed = useSinConexionSinDatos(q)
  return sinRed || (q.data === undefined && esFallaDeRed(q.error))
}
