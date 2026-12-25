import { AppState } from 'react-native'
import * as Location from 'expo-location'
import { logger } from '@/core/utils/logger'
import { estadoDelAlmacen, storage } from '@/core/utils/storage'

/**
 * La única tarea de GPS de la app. La usan el viaje del chofer y la jornada del vendedor, que pueden estar en curso a
 * la vez (la misma persona maneja y vende): cada uno se registra como consumidor y la tarea nativa corre mientras quede
 * al menos uno activo. Terminar uno nunca frena al otro.
 *
 * El nombre es el que ya tienen registrado los teléfonos: cambiarlo dejaría una tarea vieja sin definir.
 */
export const TAREA_GPS = 'forward-gps-viaje'

/**
 * Una lectura por minuto para los dos. No cambia nunca: con la app en segundo plano Android no deja rearmar el servicio
 * con otro intervalo, así que cada consumidor decide qué hace con cada lectura.
 */
export const INTERVALO_TAREA_MS = 60_000

const CLAVE_AVISO = 'gps:aviso-activo'

interface AvisoGps {
  notificationTitle: string
  notificationBody: string
}

/**
 * Con el viaje y la jornada a la vez el aviso no es de ninguno: si uno termina con la app en segundo plano, Android no
 * deja cambiarlo y tiene que seguir siendo cierto para el que queda. La jornada sola usa el mismo.
 */
export const AVISO_COMPARTIDO: AvisoGps = { notificationTitle: 'Recorrido en curso', notificationBody: 'Con la ubicación prendida se guarda tu recorrido.' }

export interface ConsumidorGps {
  nombre: 'viaje' | 'jornada'
  /** El aviso de Android mientras es el único activo. */
  aviso: AvisoGps
  /** Lee el almacén en cada llamada: la tarea también corre recién abierto el proceso, sin pantallas. */
  activo: () => boolean
  alRecibir: (lecturas: Location.LocationObject[]) => Promise<void>
}

const consumidores = new Map<string, ConsumidorGps>()

export function registrarConsumidorGps(consumidor: ConsumidorGps): void {
  consumidores.set(consumidor.nombre, consumidor)
}

const activos = () => [...consumidores.values()].filter((c) => c.activo())

/** El aviso que corresponde a los que están activos; null si no hay ninguno. */
function avisoQueToca(): { nombre: string; aviso: AvisoGps } | null {
  const [primero, ...otros] = activos()
  if (!primero) return null
  return otros.length > 0 ? { nombre: 'compartido', aviso: AVISO_COMPARTIDO } : primero
}

/** Sin dato, la tarea la arrancó una versión anterior de la app: era siempre la del viaje. */
const avisoActual = () => storage.getString(CLAVE_AVISO) ?? 'viaje'

let arrancadaAca = false
/** Si este proceso ya arrancó la tarea. Si no, puede figurar arrancada sin que el servicio corra: conviene rearmarla. */
export const tareaArrancadaEnEsteProceso = () => arrancadaAca

/** Se pidió reiniciar con la app en segundo plano: queda para la próxima vez que se arme en primer plano. */
let reinicioPendiente = false

let fila: Promise<unknown> = Promise.resolve()

/** Los pedidos al módulo nativo van de a uno: frenar y arrancar a la vez dejaría la tarea en cualquier estado. */
function enFila<T>(paso: () => Promise<T>): Promise<T> {
  const resultado = fila.then(paso)
  fila = resultado.catch(() => {})
  return resultado
}

/**
 * Balanceada ubica por WiFi y antenas. Con la precisión por ubicación de Google apagada, Android se queda sin ese
 * proveedor y no entrega ninguna lectura: ahí hace falta el chip GPS. Nunca falla.
 */
export async function precisionGps(): Promise<Location.Accuracy> {
  try {
    if ((await Location.getProviderStatusAsync()).networkAvailable === false) return Location.Accuracy.High
  } catch {
    // Sin el dato se pide como siempre.
  }
  return Location.Accuracy.Balanced
}

async function arrancar({ nombre, aviso }: { nombre: string; aviso: AvisoGps }): Promise<void> {
  await Location.startLocationUpdatesAsync(TAREA_GPS, {
    accuracy: await precisionGps(),
    timeInterval: INTERVALO_TAREA_MS,
    distanceInterval: 0,
    pausesUpdatesAutomatically: false,
    showsBackgroundLocationIndicator: true,
    foregroundService: aviso,
  })
  arrancadaAca = true
  storage.set(CLAVE_AVISO, nombre)
}

async function frenar(): Promise<void> {
  if (await Location.hasStartedLocationUpdatesAsync(TAREA_GPS)) await Location.stopLocationUpdatesAsync(TAREA_GPS)
  arrancadaAca = false
  reinicioPendiente = false
  storage.remove(CLAVE_AVISO)
}

/** Volver a arrancar una tarea en curso solo le cambia el aviso. En segundo plano Android lo rechaza y sigue igual. */
async function cambiarAviso(toca: { nombre: string; aviso: AvisoGps }): Promise<void> {
  if (avisoActual() === toca.nombre) return
  try {
    await arrancar(toca)
  } catch {
    // Queda el aviso anterior hasta la próxima vez que se arme con la app en primer plano.
  }
}

/**
 * Deja la tarea corriendo para los consumidores activos (el que llama ya tiene que estarlo). Tira si no se pudo arrancar.
 * `reiniciar`: si figura arrancada, la frena y la arranca de nuevo. Con la app en segundo plano Android rechaza el
 * arranque y quedaría frenada para todos: ahí no se toca, y se reinicia la próxima vez que se arme en primer plano.
 * Devuelve si la arrancó.
 */
export const armarTareaGps = ({ reiniciar = false } = {}): Promise<boolean> => enFila(async () => {
  const toca = avisoQueToca()
  if (!toca) return false
  if (await Location.hasStartedLocationUpdatesAsync(TAREA_GPS)) {
    reinicioPendiente ||= reiniciar
    if (!reinicioPendiente || AppState.currentState !== 'active') {
      await cambiarAviso(toca)
      return false
    }
    await Location.stopLocationUpdatesAsync(TAREA_GPS)
  }
  await arrancar(toca)
  reinicioPendiente = false
  return true
})

/** Un consumidor terminó: frena la tarea solo si no queda otro. Nunca falla. */
export const soltarTareaGps = (): Promise<void> => enFila(async () => {
  try {
    const toca = avisoQueToca()
    if (!toca) await frenar()
    else if (await Location.hasStartedLocationUpdatesAsync(TAREA_GPS)) await cambiarAviso(toca)
  } catch (e) {
    logger.warn('No se pudo frenar el GPS', e)
  }
})

/** Frena para todos: con la ubicación del teléfono apagada la tarea no se recupera sola y hay que rearmarla después. */
export const frenarTareaGps = (): Promise<void> => enFila(async () => {
  try {
    await frenar()
  } catch (e) {
    logger.warn('No se pudo frenar el GPS', e)
  }
})

interface EventoDeLecturas {
  data?: { locations?: Location.LocationObject[] }
  error: { message: string } | null
}

/**
 * Sin pantallas nadie conectó el cliente de la API con la sesión guardada. Se carga recién acá, con la tarea ya definida:
 * una falla no puede dejarla sin definir ni perder la lectura, que se guarda igual y sale más adelante.
 */
async function prepararEnvio(): Promise<void> {
  try {
    const { prepararClienteSinPantallas } = require('@/features/auth/lib/clienteDeLaSesion') as typeof import('@/features/auth/lib/clienteDeLaSesion')
    await prepararClienteSinPantallas()
  } catch (e) {
    logger.warn('No se pudo preparar el envío de la ubicación', e)
  }
}

/** Reparte cada lectura. Nunca se escriben coordenadas en el log. */
export async function alRecibirLecturas({ data, error }: EventoDeLecturas): Promise<void> {
  try {
    if (error) {
      logger.warn('El GPS informó una falla', error.message)
      return
    }
    const almacen = estadoDelAlmacen()
    if (almacen.bloqueado) {
      // SEG-01: no se puede leer quién está activo (el almacén está en memoria): frenar la tarea nativa la cortaría sin aviso.
      logger.warn('El GPS no puede leer el almacén bloqueado; la tarea sigue', almacen.motivo)
      return
    }
    const quienes = activos()
    if (quienes.length === 0) {
      await soltarTareaGps()
      return
    }
    await prepararEnvio()
    const lecturas = data?.locations ?? []
    const resultados = await Promise.allSettled(quienes.map((c) => c.alRecibir(lecturas)))
    for (const r of resultados) if (r.status === 'rejected') logger.warn('No se pudo guardar la lectura del GPS', r.reason)
  } catch (e) {
    logger.warn('No se pudo guardar la lectura del GPS', e)
  }
}

/*
 * Android y iOS exigen la definición al cargar el bundle, no dentro de un componente: si una lectura encuentra la
 * tarea sin definir, expo-task-manager la da de baja. Por eso `index.js` carga `registroGps` antes que las pantallas.
 *
 * `require` con try: importar expo-task-manager en un binario sin su módulo nativo tira error al cargar, y desde
 * el arranque eso sería no abrir la app. Sin la tarea, `startLocationUpdatesAsync` falla y se trabaja sin ubicación.
 */
try {
  const TaskManager = require('expo-task-manager') as typeof import('expo-task-manager')
  TaskManager.defineTask<{ locations?: Location.LocationObject[] }>(TAREA_GPS, alRecibirLecturas)
} catch (e) {
  logger.warn('El GPS no está disponible en esta versión de la app', e)
}
