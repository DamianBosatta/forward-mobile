import { useQueryClient } from '@tanstack/react-query'
import { useAuthStore } from '@/core/auth/store/auth.store'
import { invalidarTodo } from '@/libs/api-client/invalidaciones'
import { elegirDepositoDeSesion } from '../lib/depositoDeSesion'
import { useDepositoSesionEfectivo } from './useDepositoDeSesion'

/**
 * Único camino para cambiar el depósito de la sesión (selector de Inicio y "Ir a X"): guarda la elección y vuelve a
 * pedir todo lo que estaba en caché, que se pidió con el depósito anterior (como la web).
 */
export function useCambiarDepositoDeSesion(): (nuevo: string | null) => void {
  const usuarioId = useAuthStore((s) => s.user?.id ?? null)
  const depositoId = useDepositoSesionEfectivo()
  const queryClient = useQueryClient()
  return (nuevo) => {
    if (!usuarioId || nuevo === depositoId) return
    elegirDepositoDeSesion(usuarioId, nuevo)
    // Invalidar no corta una primera carga sin datos: sin esto su respuesta, del depósito anterior, ganaría (S19).
    // En la misma vuelta que la elección, para que ninguna pantalla se pinte con el depósito nuevo y sin estar pidiendo.
    void queryClient.cancelQueries()
    void invalidarTodo(queryClient)
  }
}
