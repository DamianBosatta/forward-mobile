import { useEffect } from 'react'
import { AppState } from 'react-native'
import { useQueryClient } from '@tanstack/react-query'
import { useAuthStore } from '@/features/auth/store/auth.store'
import { useAvisosNoLeidosQuery } from '@/libs/api-client/notificaciones'
import { fiscalesSinLeer } from './avisos'
import { invalidarNotificaciones } from '@/libs/api-client/invalidaciones'
import { useActualizacionLista } from '@/core/updates/useActualizacionPendiente'

/** Cada cuánto se vuelve a mirar el badge con la app abierta (un push lo refresca al llegar; esto cubre al que no tiene push). */
export const INTERVALO_BADGE_MS = 60_000

/** Cantidad de avisos sin leer del usuario, más uno si hay una versión nueva de la app esperando; cero sin sesión o mientras no llega. */
export function useAvisosNoLeidos(): number {
  const autenticado = useAuthStore((s) => s.isAuthenticated)
  const actualizacion = useActualizacionLista((s) => s.pendiente) ? 1 : 0
  return (useAvisosNoLeidosQuery(autenticado, INTERVALO_BADGE_MS, fiscalesSinLeer).data ?? 0) + actualizacion
}

/**
 * Montado una vez en la raíz: al volver la app al frente, la bandeja y el badge se vuelven a
 * pedir (también para quien no tiene push: sin permiso, simulador o servidor viejo).
 */
export function AvisosAlVolver() {
  const qc = useQueryClient()
  useEffect(() => {
    const sub = AppState.addEventListener('change', (estado) => {
      if (estado === 'active') void invalidarNotificaciones(qc)
    })
    return () => sub.remove()
  }, [qc])
  return null
}
