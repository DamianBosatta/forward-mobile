import * as Location from 'expo-location'
import { useAuthStore } from '@/core/auth/store/auth.store'
import { logger } from '@/core/utils/logger'
import { storage } from '@/core/utils/storage'
import { encolarPosiciones, type PosicionEnCola } from './colaPosiciones'
import { enviarPosicionesPendientes, type ResultadoEnvioPosiciones } from './enviarPosiciones'
// La jornada usa la misma tarea: tiene que estar registrada aunque Android arranque solo el JS, sin pantallas.
import '@/features/jornada/lib/registroJornada'
import { avisarSiLlego } from '../llegada/avisoDeLlegada'
import { aPosicion } from './lecturas'
import { pedirPermisoDeAvisos, ubicacionApagada } from './permisosGps'
import { armarTareaGps, frenarTareaGps, registrarConsumidorGps, soltarTareaGps } from './tareaCompartida'

/**
 * GPS del viaje (S5): una lectura por minuto mientras el viaje está en curso, en un servicio con notificación de
 * Android. Nada de acá frena el viaje: sin permiso o con una falla del módulo nativo, el chofer trabaja igual y la web
 * muestra "sin señal".
 *
 * El servicio con notificación no necesita ACCESS_BACKGROUND_LOCATION (`LocationModule.kt`, startLocationUpdatesAsync):
 * alcanza con el permiso "mientras se usa la app", pero hay que arrancarlo con la app en primer plano.
 */
export { TAREA_GPS } from './tareaCompartida'
export { pedirEncenderUbicacion } from './permisosGps'

const CLAVE_ACTIVO = 'gps-viaje:activo'
const claveSinRegistro = (usuarioId: string) => `gps-viaje:sin-registro:${usuarioId}`

/**
 * `omitido`: este viaje ya no se registra (terminó, el servidor lo cerró o el chofer dijo "Ahora no").
 * `pedidoFallido`: the system request itself failed (nobody said no); the trip is left out, as with a denial.
 */
export type ResultadoRegistro = 'registrando' | 'preguntar' | 'sinPermiso' | 'sinServicio' | 'omitido' | 'pedidoFallido'

interface ViajeActivo {
  hojaDeRutaId: string
  usuarioId: string
}

function leerActivo(): ViajeActivo | null {
  try {
    const v = JSON.parse(storage.getString(CLAVE_ACTIVO) ?? 'null') as Partial<ViajeActivo> | null
    return v?.hojaDeRutaId && v.usuarioId ? { hojaDeRutaId: v.hojaDeRutaId, usuarioId: v.usuarioId } : null
  } catch {
    return null
  }
}

const seOmite = (hojaDeRutaId: string, usuarioId: string) => storage.getString(claveSinRegistro(usuarioId)) === hojaDeRutaId
const omitir = (hojaDeRutaId: string, usuarioId: string) => storage.set(claveSinRegistro(usuarioId), hojaDeRutaId)

/** El viaje deja de registrarse. La tarea sigue si la jornada del vendedor la necesita. */
function frenarViaje(): Promise<void> {
  storage.remove(CLAVE_ACTIVO)
  return soltarTareaGps()
}

async function arrancarTarea(hojaDeRutaId: string, usuarioId: string, reiniciar = false): Promise<ResultadoRegistro> {
  if (await ubicacionApagada()) {
    // Una tarea arrancada sin proveedor no se recupera sola al prender la ubicación: se frena para rearmarla después.
    storage.remove(CLAVE_ACTIVO)
    await frenarTareaGps()
    return 'sinServicio'
  }
  // Antes de arrancar: la primera lectura ya tiene que saber de qué viaje es.
  storage.set(CLAVE_ACTIVO, JSON.stringify({ hojaDeRutaId, usuarioId } satisfies ViajeActivo))
  try {
    await armarTareaGps({ reiniciar })
    return 'registrando'
  } catch (e) {
    storage.remove(CLAVE_ACTIVO)
    logger.warn('No se pudo arrancar el GPS del viaje', e)
    return 'sinPermiso'
  }
}

async function evaluar(hojaDeRutaId: string, usuarioId: string, reiniciar: boolean): Promise<ResultadoRegistro> {
  if (seOmite(hojaDeRutaId, usuarioId)) return 'omitido'
  try {
    const permiso = await Location.getForegroundPermissionsAsync()
    if (permiso.granted) return await arrancarTarea(hojaDeRutaId, usuarioId, reiniciar)
    return permiso.canAskAgain ? 'preguntar' : 'sinPermiso'
  } catch (e) {
    logger.warn('No se pudo leer el permiso de ubicación', e)
    return 'sinPermiso'
  }
}

let comenzando: Promise<ResultadoRegistro> | null = null

/**
 * Al iniciar el recorrido, y cada vez que la consola muestra un viaje en curso del chofer (un reinicio del teléfono o
 * volver a entrar lo había frenado). No pide nada al sistema: si falta preguntar, devuelve `preguntar`.
 * `reiniciar`: si la tarea figura arrancada, la frena y la arranca de nuevo (el primer intento tras abrir la app).
 */
export function comenzarRegistroGps(hojaDeRutaId: string, usuarioId: string, { reiniciar = false } = {}): Promise<ResultadoRegistro> {
  comenzando ??= evaluar(hojaDeRutaId, usuarioId, reiniciar).finally(() => { comenzando = null })
  return comenzando
}

/** El chofer leyó la explicación y aceptó: recién ahora sale el pedido del sistema. */
export async function aceptarPermisoGps(hojaDeRutaId: string, usuarioId: string): Promise<ResultadoRegistro> {
  try {
    const permiso = await Location.requestForegroundPermissionsAsync()
    if (permiso.granted) {
      void pedirPermisoDeAvisos()
      return await arrancarTarea(hojaDeRutaId, usuarioId)
    }
  } catch (e) {
    logger.warn('No se pudo pedir el permiso de ubicación', e)
    omitir(hojaDeRutaId, usuarioId)
    return 'pedidoFallido'
  }
  omitir(hojaDeRutaId, usuarioId)
  return 'sinPermiso'
}

/** "Ahora no": este viaje sigue sin ubicación y no se vuelve a preguntar. */
export const rechazarPermisoGps = (hojaDeRutaId: string, usuarioId: string): void => omitir(hojaDeRutaId, usuarioId)

const alCerrarViaje = (usuarioId: string) => (hojaDeRutaId: string) => {
  omitir(hojaDeRutaId, usuarioId)
  if (leerActivo()?.hojaDeRutaId === hojaDeRutaId) void frenarViaje()
}

/** Manda lo que espera; si el servidor da por cerrado un viaje, frena su registro y descarta su cola. */
export const enviarPosiciones = (usuarioId: string): Promise<ResultadoEnvioPosiciones> =>
  enviarPosicionesPendientes(usuarioId, alCerrarViaje(usuarioId))

/** El viaje finalizó: frena y sube lo que quedó (el servidor lo acepta hasta la hora de llegada). Nunca falla. */
export async function terminarRegistroGps(hojaDeRutaId: string, usuarioId: string): Promise<void> {
  omitir(hojaDeRutaId, usuarioId)
  if (leerActivo()?.hojaDeRutaId === hojaDeRutaId) await frenarViaje()
  try {
    await enviarPosiciones(usuarioId)
  } catch (e) {
    logger.warn('No se pudieron mandar las posiciones del viaje', e)
  }
}

registrarConsumidorGps({
  nombre: 'viaje',
  aviso: {
    notificationTitle: 'Viaje en curso',
    // Fijo y cierto en los dos casos: con la ubicación apagada en segundo plano no corre JS y el texto no se puede cambiar.
    // La condición va primero porque Android corta la línea al final.
    notificationBody: 'Con la ubicación prendida, la oficina ve tu recorrido.',
  },
  activo: () => {
    const activo = leerActivo()
    if (!activo) return false
    const enSesion = useAuthStore.getState().user?.id
    if (enSesion === activo.usuarioId) return true
    // Sin sesión no se registra, y tampoco se borra: puede ser que no se haya podido leer.
    if (!enSesion) return false
    // El viaje es de otra persona: no se registra ni queda esperando.
    storage.remove(CLAVE_ACTIVO)
    return false
  },
  alRecibir: async (lecturas) => {
    const activo = leerActivo()
    if (!activo) return
    const posiciones = lecturas.flatMap((l): PosicionEnCola[] => {
      const posicion = aPosicion(l)
      return posicion ? [{ ...posicion, hojaDeRutaId: activo.hojaDeRutaId }] : []
    })
    encolarPosiciones(activo.usuarioId, posiciones)
    // Antes de mandar: sin señal también se avisa. Si falla, el registro del viaje sigue igual.
    const aviso = avisarSiLlego(activo.usuarioId, activo.hojaDeRutaId, posiciones).catch((e) => logger.warn('No se pudo revisar la llegada', e))
    await enviarPosiciones(activo.usuarioId)
    await aviso
  },
})

// Cualquier cierre de sesión (manual o forzado) frena el registro; la cola queda, como las otras colas por usuario.
useAuthStore.subscribe((estado, antes) => {
  if (antes.isAuthenticated && !estado.isAuthenticated) void frenarViaje()
})
