import * as Sentry from '@sentry/react-native'
import NetInfo, { type NetInfoState } from '@react-native-community/netinfo'

/**
 * S4/S5: screen timing per phone. Sentry already records the device model, OS, release, OTA update, app start, http spans
 * and one transaction per navigation named with the route pattern. This adds only what it lacks: time to initial display
 * and the connection type. Nothing here reads customer data; everything is best effort and never throws into the app.
 */

export type Conexion = 'wifi' | 'datos' | 'sin-red' | 'otra'

/** Same rule as `useNetworkStatus`: only an affirmed "not connected" is "sin-red". */
export function tipoDeConexion(red: { type: string; isConnected: boolean | null }): Conexion {
  if (red.isConnected === false || red.type === 'none') return 'sin-red'
  if (red.type === 'wifi') return 'wifi'
  if (red.type === 'cellular') return 'datos'
  return 'otra'
}

/** Tags every later event and transaction with `conexion` and `conexion.generacion` (2g/3g/4g/5g, else "ninguna"). */
export function iniciarMedicionDeConexion(dsn: string | undefined): () => void {
  if (!dsn) return () => {}
  try {
    return NetInfo.addEventListener((estado: NetInfoState) => {
      try {
        Sentry.setTag('conexion', tipoDeConexion(estado))
        Sentry.setTag('conexion.generacion', (estado.type === 'cellular' ? estado.details?.cellularGeneration : null) ?? 'ninguna')
      } catch {
        // measuring must never break the app
      }
    })
  } catch {
    return () => {}
  }
}

/**
 * Replaces the default Expo Router integration (same name) with time to initial display on. It needs no new native code:
 * it uses the Sentry native module the app already ships.
 */
export function integracionDeRutas() {
  return Sentry.expoRouterIntegration({ enableTimeToInitialDisplay: true })
}
