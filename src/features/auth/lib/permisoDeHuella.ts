import Constants from 'expo-constants'
import { Platform } from 'react-native'
import { ApiError } from '@/core/api/client'
import { esError, esSinRespuesta, mensajeDeError } from '@/core/api/errores'
import { logger } from '@/core/utils/logger'
import { storage } from '@/core/utils/storage'
import { anularPermisoDeDispositivo, emitirPermisoDeDispositivo, type PermisoDeDispositivo } from '@/libs/api-client/sesiones'
import { useAuthStore } from '../store/auth.store'
import { declineBiometricLogin, forgetPermission, savePermission } from '../utils/biometrics'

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

/** A note that cannot be written never stops turning the fingerprint on or off. `null` deletes it. */
function anotar(clave: string, valor: string | null): void {
  try {
    if (valor === null) storage.remove(clave)
    else storage.set(clave, valor)
  } catch (e) {
    logger.warn('No se pudo anotar el estado de la huella', e)
  }
}

/**
 * Permissions already out of use on the phone that the server has not revoked yet, by user: only their owner can revoke
 * them. Ids only, they open nothing. Kept on logout, like the other per-user queues (`cerrarSesion`).
 */
const clavePorAnular = (usuarioId: string) => `huella-por-anular:${usuarioId}`

function porAnular(usuarioId: string): string[] {
  try {
    const ids: unknown = JSON.parse(storage.getString(clavePorAnular(usuarioId)) ?? '[]')
    return Array.isArray(ids) ? ids.filter((id): id is string => typeof id === 'string') : []
  } catch {
    return []
  }
}

const guardarPorAnular = (usuarioId: string, ids: string[]) =>
  anotar(clavePorAnular(usuarioId), ids.length ? JSON.stringify(ids) : null)

const haySesionDe = (usuarioId: string | undefined) => {
  const { isAuthenticated, user } = useAuthStore.getState()
  return isAuthenticated && user?.id === usuarioId
}

/**
 * `anulada`: the server no longer accepts it. `pendiente`: it was not possible now, it is retried when that person signs
 * in again. `solo-telefono`: there was nothing of theirs to revoke on the server.
 */
export type ResultadoDeApagar = 'anulada' | 'pendiente' | 'solo-telefono'

/**
 * Revokes a permission on the server, or leaves it pending. Written down before asking: closing the app meanwhile does
 * not lose it. Without its owner's session it does not ask, the 401 would close whatever session is open. Never throws.
 */
async function anularEnElServidor(usuarioId: string, id: string): Promise<ResultadoDeApagar> {
  guardarPorAnular(usuarioId, [...new Set([...porAnular(usuarioId), id])])
  if (!haySesionDe(usuarioId)) return 'pendiente'
  let resultado: ResultadoDeApagar = 'anulada'
  try {
    await anularPermisoDeDispositivo(id)
  } catch (e) {
    // By the API's code, not the status: a proxy or a firewall also answers 404 and 403, and that settles nothing.
    // `NoEncontrado`: already revoked. `SinPermiso`: it is not this person's, asking again changes nothing.
    if (esError(e, 'SinPermiso')) resultado = 'solo-telefono'
    else if (!esError(e, 'NoEncontrado')) {
      logger.info('Permiso de huella sin anular en el servidor', e instanceof ApiError ? e.status : 'sin respuesta')
      return 'pendiente'
    }
  }
  guardarPorAnular(usuarioId, porAnular(usuarioId).filter((pendiente) => pendiente !== id))
  return resultado
}

/** After a sign-in: revokes what this person left pending. Never throws and nobody waits for it. */
export async function anularPermisosPendientes(): Promise<void> {
  const usuarioId = useAuthStore.getState().user?.id
  if (!usuarioId) return
  for (const id of porAnular(usuarioId)) await anularEnElServidor(usuarioId, id)
}

/** When the server answered that it does not have the permission yet (404); Mi cuenta can still try. */
const CLAVE_SERVIDOR_SIN_HUELLA = 'huella-servidor-sin-permiso'
const DIAS_SIN_OFRECER = 7

/** True for a few days after that answer: offering it at every login would fail every time. It is not the person's "no". */
export function servidorSinHuella(): boolean {
  const desde = Number(storage.getString(CLAVE_SERVIDOR_SIN_HUELLA))
  return desde > 0 && Date.now() - desde < DIAS_SIN_OFRECER * 24 * 60 * 60 * 1000
}

/**
 * Asks the server for the permission with the password the person just typed and saves it behind the fingerprint.
 * Never throws; if it fails, nothing is saved and the open session is not affected.
 */
export async function activarHuella({ usuario, password }: { usuario: string; password: string }): Promise<ResultadoDeActivar> {
  const deQuien = useAuthStore.getState().user?.id
  const sesionCerrada = noActivada('La sesión se cerró antes de activar la huella.')
  if (!deQuien || !haySesionDe(deQuien)) return sesionCerrada

  let emitido: PermisoDeDispositivo
  try {
    // Trimmed as the login does: it is the password that opened the session.
    emitido = await emitirPermisoDeDispositivo({ password: password.trim(), dispositivo: nombreDelTelefono() })
  } catch (e) {
    if (e instanceof ApiError && e.status === 404) anotar(CLAVE_SERVIDOR_SIN_HUELLA, String(Date.now()))
    return noActivada(motivoDeNoEmitir(e))
  }
  if (!emitido?.id || !emitido.permiso) return noActivada('No pudimos activar la huella. Probá de nuevo en un rato.')
  anotar(CLAVE_SERVIDOR_SIN_HUELLA, null)
  // The person left, or someone else came in, while the server answered: nothing is saved under another name.
  if (!haySesionDe(deQuien)) {
    void anularEnElServidor(deQuien, emitido.id)
    return sesionCerrada
  }

  try {
    await savePermission({ id: emitido.id, permiso: emitido.permiso, usuario: usuario.trim(), venceEn: emitido.venceEn })
  } catch {
    void anularEnElServidor(deQuien, emitido.id)
    return noActivada('No se confirmó la huella en el teléfono.')
  }
  // The system prompt can take long: if the session was closed meanwhile, what it saved goes (and only that).
  if (!haySesionDe(deQuien)) {
    void anularEnElServidor(deQuien, emitido.id)
    await forgetPermission(emitido.id)
    return sesionCerrada
  }
  return { activada: true }
}

/**
 * Mi cuenta's switch off: the phone first, so it works offline, and then the server. The result is what the server did,
 * for the screen not to announce a permission as revoked when it was not. It throws, with the fingerprint still on, only
 * if the phone could not delete it.
 */
export async function apagarHuella(usuario: string): Promise<ResultadoDeApagar> {
  const deQuien = useAuthStore.getState().user?.id
  const id = await declineBiometricLogin(usuario)
  return id && deQuien ? anularEnElServidor(deQuien, id) : 'solo-telefono'
}
