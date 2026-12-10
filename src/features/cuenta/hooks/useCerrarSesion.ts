import { Alert } from 'react-native'
import { useRouter } from 'expo-router'
import { safeHaptics } from '@/core/utils/haptics'
import { setApiUrl } from '@/core/api/client'
import { useAuthStore } from '@/features/auth/store/auth.store'
import { cerrarSesion as cerrarSesionEnElTelefono } from '@/features/auth/lib/cerrarSesion'
import { numeroDeSesion } from '@/features/auth/lib/numeroDeSesion'
import { darDeBajaPushAntesDeSalir } from '@/features/notificaciones'
import { AVISO_SESION_NO_CERRADA_EN_TODOS, cerrarSesionEnElServidor } from '../api/cuenta'

/**
 * Cerrar sesión desde la pantalla (Mi cuenta y el menú lateral) o por cambiar de servidor: da de baja el celular para
 * push, revoca en el servidor (mejor esfuerzo; si no se pudo, lo dice), borra todo lo de la sesión en el teléfono con el
 * único `cerrarSesion()` de auth y vuelve al login.
 *
 * Each wait can outlive the session: a background request may close it, and someone may sign in again. Only the session
 * the person asked to close is revoked and closed; if another one is open by then, the rest of the sign-out is dropped.
 */
export function useCerrarSesion() {
  const router = useRouter()

  const salir = async (antesDeCerrar: () => void | Promise<void>) => {
    const sesion = numeroDeSesion()
    const sigueSiendoLaMisma = () => numeroDeSesion() === sesion
    const hayOtraAbierta = () => !sigueSiendoLaMisma() && useAuthStore.getState().isAuthenticated
    // From here on it is a sign-out by hand, which keeps the fingerprint: a background request rejected by this very
    // revocation would otherwise force the logout and delete the permission that opened the session.
    useAuthStore.getState().setPermisoDeOrigen(null)
    // Antes de revocar: después, el token de acceso ya no vale.
    await darDeBajaPushAntesDeSalir()
    const revocada = sigueSiendoLaMisma() && (await cerrarSesionEnElServidor())
    if (hayOtraAbierta()) return
    if (!revocada) Alert.alert('Sesión cerrada solo aquí', AVISO_SESION_NO_CERRADA_EN_TODOS)
    await antesDeCerrar()
    if (hayOtraAbierta()) return
    if (sigueSiendoLaMisma()) await cerrarSesionEnElTelefono()
    router.replace('/login')
  }

  return {
    cerrarSesion: () => salir(() => safeHaptics.notification('success')),
    /** La URL cambia recién después de revocar: el logout tiene que ir al servidor donde está la sesión. */
    cambiarDeServidor: (destino: string) => salir(() => setApiUrl(destino)),
  }
}
