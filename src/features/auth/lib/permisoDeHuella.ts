import Constants from 'expo-constants'
import { Platform } from 'react-native'
import { ApiError } from '@/core/api/client'
import { esError, esSinRespuesta, mensajeDeError } from '@/core/api/errores'
import { logger } from '@/core/utils/logger'
import { anularPermisoDeDispositivo, emitirPermisoDeDispositivo, type PermisoDeDispositivo } from '@/libs/api-client/sesiones'
import { useAuthStore } from '../store/auth.store'
import { declineBiometricLogin, forgetBiometricLogin, savePermission } from '../utils/biometrics'

/**
 * Turning the fingerprint on and off (api-contract, "Permiso de dispositivo para la huella"). The password only
 * travels to the server in the issue request and is never stored; what stays on the phone is the permission.
 * Called directly, never through `useMutation`: its variables would sit in the mutation cache.
 */

const LARGO_MAXIMO_DEL_NOMBRE = 100

/** What the person reads in the list of devices: the model on Android, the phone's name on iOS. */
export function nombreDelTelefono(): string {
  const nombre = Constants.deviceName?.trim() || (Platform.OS === 'ios' ? 'iPhone' : 'Teléfono Android')
  return nombre.slice(0, LARGO_MAXIMO_DEL_NOMBRE)
}

export type ResultadoDeActivar = { activada: true } | { activada: false; motivo: string }

const noActivada = (motivo: string): ResultadoDeActivar => ({ activada: false, motivo })

/** By `codigo` and status, never by the server's text. */
function motivoDeNoEmitir(e: unknown): string {
  // The server answers the same for both on purpose, so the text cannot claim only one.
  if (esError(e, 'SolicitudInvalida')) return 'La contraseña no es correcta o la cuenta está bloqueada.'
  if (e instanceof ApiError && e.status === 404) return 'Entrar con huella todavía no está disponible.'
  if (e instanceof ApiError && e.status === 429) return 'Hubo demasiados intentos. Esperá un momento y probá de nuevo.'
  if (esSinRespuesta(e)) return mensajeDeError(e)
  return 'No pudimos activar la huella. Probá de nuevo en un rato.'
}

/** Never throws and nobody waits for it: offline, or already revoked (404), the phone is already clean. */
async function anularEnElServidor(id: string): Promise<void> {
  try {
    await anularPermisoDeDispositivo(id)
  } catch (e) {
    logger.info('Permiso de huella sin anular en el servidor', e instanceof ApiError ? e.status : 'sin respuesta')
  }
}

/**
 * Asks the server for the permission with the password the person just typed and saves it behind the fingerprint.
 * Never throws; if it fails, nothing is saved and the open session is not affected.
 */
export async function activarHuella({ usuario, password }: { usuario: string; password: string }): Promise<ResultadoDeActivar> {
  const deQuien = useAuthStore.getState().user?.id
  const sigueLaSesion = () => {
    const { isAuthenticated, user } = useAuthStore.getState()
    return isAuthenticated && user?.id === deQuien
  }
  const sesionCerrada = noActivada('La sesión se cerró antes de activar la huella.')
  if (!sigueLaSesion()) return sesionCerrada

  let emitido: PermisoDeDispositivo
  try {
    // Trimmed as the login does: it is the password that opened the session.
    emitido = await emitirPermisoDeDispositivo({ password: password.trim(), dispositivo: nombreDelTelefono() })
  } catch (e) {
    return noActivada(motivoDeNoEmitir(e))
  }
  if (!emitido?.id || !emitido.permiso) return noActivada('No pudimos activar la huella. Probá de nuevo en un rato.')
  // The person left, or someone else came in, while the server answered: nothing is saved under another name.
  if (!sigueLaSesion()) return sesionCerrada

  try {
    await savePermission({ id: emitido.id, permiso: emitido.permiso, usuario: usuario.trim(), venceEn: emitido.venceEn })
  } catch {
    void anularEnElServidor(emitido.id)
    return noActivada('No se confirmó la huella en el teléfono.')
  }
  // The system prompt can take long: a session closed meanwhile already deleted the fingerprint, so this one goes too.
  if (!sigueLaSesion()) {
    await forgetBiometricLogin()
    return sesionCerrada
  }
  return { activada: true }
}

/** Mi cuenta's switch off: the phone first, so it works offline; the server as best effort, without waiting. */
export async function apagarHuella(usuario: string): Promise<void> {
  const id = await declineBiometricLogin(usuario)
  if (id) void anularEnElServidor(id)
}
