import { useCallback } from 'react'
import { useAuthStore } from '@/features/auth/store/auth.store'
import { useAuth } from '@/features/auth/hooks/useAuth'
import { gestorStock } from './stockEnVivo'
import { useAvisosEnVivo } from './useAvisosEnVivo'

/** Una conexión de avisos por app, mientras hay sesión. Se monta una vez en el layout raíz. */
export function AvisosEnVivo() {
  const autenticado = useAuthStore((s) => s.isAuthenticated && !!s.accessToken)
  const { refreshPermissions } = useAuth()
  const refrescarSesion = useCallback(() => { void refreshPermissions() }, [refreshPermissions])
  useAvisosEnVivo(autenticado, gestorStock, refrescarSesion)
  return null
}
