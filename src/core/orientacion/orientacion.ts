import { useEffect } from 'react'
import { Dimensions, Platform } from 'react-native'
import * as ScreenOrientation from 'expo-screen-orientation'
import { BREAKPOINTS } from '@/libs/useResponsive'
import { logger } from '@/core/utils/logger'

// Sentry ANR FORWARD-MOBILE-1H: rotating a low-end phone repeatedly made every image view relayout on the
// main thread. Phones stay in portrait; tablets (shortest side >= 600 dp) rotate freely.
export function esTelefono(ancho: number, alto: number): boolean {
  return Math.min(ancho, alto) < BREAKPOINTS.tablet
}

export function useFijarVerticalEnTelefono(): void {
  useEffect(() => {
    if (Platform.OS === 'web') return
    const { width, height } = Dimensions.get('window')
    if (!esTelefono(width, height)) return
    try {
      ScreenOrientation.lockAsync(ScreenOrientation.OrientationLock.PORTRAIT_UP).catch((error) => {
        logger.warn('No se pudo fijar la orientación vertical', error)
      })
    } catch (error) {
      logger.warn('No se pudo fijar la orientación vertical', error)
    }
  }, [])
}
