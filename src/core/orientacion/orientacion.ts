import { useState } from 'react'
import { Dimensions, Platform } from 'react-native'
import { BREAKPOINTS } from '@/libs/useResponsive'

// Sentry ANR FORWARD-MOBILE-1H: rotating a low-end phone repeatedly made every image view relayout on the
// main thread. Phones (shortest side < 600 dp) stay in portrait; tablets rotate freely.
export function esTelefono(ancho: number, alto: number): boolean {
  return Math.min(ancho, alto) < BREAKPOINTS.tablet
}

/**
 * `orientation` option for the root native stack; nested screens inherit it from react-native-screens, so it ships
 * over the air with no extra native module. Tablets and web get no value at all: 'default' would take upside-down
 * away from an iPad.
 */
export function useOrientacionDePantalla(): 'portrait_up' | undefined {
  // Read once, from the whole screen rather than the window: keyboard, rotation or split screen must not flip it.
  const [orientacion] = useState(() => {
    if (Platform.OS === 'web') return undefined
    const { width, height } = Dimensions.get('screen')
    return esTelefono(width, height) ? ('portrait_up' as const) : undefined
  })
  return orientacion
}
