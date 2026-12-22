import type { LocationObject } from 'expo-location'
import type { PosicionViaje } from '@/libs/api-client/types'

const redondeado = (n: number) => Math.round(n * 10) / 10

/** Una lectura como la pide el contrato; null si el servidor rechazaría todo el lote por ella. iOS manda -1 sin dato. */
export function aPosicion({ coords, timestamp }: LocationObject): PosicionViaje | null {
  const { latitude: latitud, longitude: longitud, accuracy, speed } = coords
  if (!(Math.abs(latitud) <= 90) || !(Math.abs(longitud) <= 180) || !Number.isFinite(timestamp)) return null
  return {
    latitud,
    longitud,
    ...(accuracy != null && accuracy >= 0 ? { precisionMetros: redondeado(accuracy) } : {}),
    ...(speed != null && speed >= 0 ? { velocidadKmh: redondeado(speed * 3.6) } : {}),
    registradaEn: new Date(timestamp).toISOString(),
  }
}
