import { Platform } from 'react-native'
import * as Location from 'expo-location'
import * as Notifications from 'expo-notifications'
import { logger } from '@/core/utils/logger'

/** Con la ubicación del teléfono apagada el servicio nativo arranca igual pero sin proveedor: no registra nada. */
export async function ubicacionApagada(): Promise<boolean> {
  try {
    return !(await Location.hasServicesEnabledAsync())
  } catch (e) {
    logger.warn('No se pudo leer si la ubicación del teléfono está prendida', e)
    return false
  }
}

/** The app has no location permission, as opposed to the phone's location being off. A failed read proves nothing. */
export async function permisoDeLaAppDenegado(): Promise<boolean> {
  try {
    return !(await Location.getForegroundPermissionsAsync()).granted
  } catch (e) {
    logger.warn('No se pudo leer el permiso de ubicación', e)
    return false
  }
}

/**
 * Android 13+: la notificación del servicio de ubicación necesita el permiso de notificaciones. Se pide sin que una
 * falla o un "no" frenen el trabajo: el servicio corre igual, solo sin aviso visible.
 */
export async function pedirPermisoDeAvisos(): Promise<void> {
  try {
    await Notifications.requestPermissionsAsync()
  } catch (e) {
    logger.warn('No se pudo pedir el permiso de notificaciones', e)
  }
}

/**
 * Android: muestra el diálogo del sistema "prender la ubicación". Si la persona lo rechaza o falla, no pasa nada: el
 * aviso sigue y el próximo reintento vuelve a mirar.
 */
export async function pedirEncenderUbicacion(): Promise<void> {
  if (Platform.OS !== 'android') return
  try {
    await Location.enableNetworkProviderAsync()
  } catch (e) {
    logger.warn('No se prendió la ubicación desde el diálogo del sistema', e)
  }
}
