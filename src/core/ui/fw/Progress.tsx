import React from 'react'
import { View } from 'react-native'
import { radii, useColors, useIsDark } from '@/libs/theme'

const ALTO = 8

interface ProgressProps {
  value: number
  max: number
  /** Qué mide la barra; lo lee el lector de pantalla. */
  accessibilityLabel: string
  /** Sobre la barra superior (consola del chofer) la pista cambia de color. */
  sobreBarra?: boolean
}

/** Barra de avance FWD: 8 de alto, en el verde de "hecho" (ícono sin relleno sobre superficie, relleno sobre la barra). Sin animación. */
export function Progress({ value, max, accessibilityLabel, sobreBarra = false }: ProgressProps) {
  const c = useColors()
  const oscuro = useIsDark()
  const proporcion = max > 0 ? Math.min(1, Math.max(0, value / max)) : 0
  const pista = sobreBarra && !oscuro ? c.textSecondary : sobreBarra ? c.borderStrong : c.surfaceAlt
  const relleno = sobreBarra ? c.hechoFill : c.hechoIcon
  return (
    <View
      accessibilityRole="progressbar"
      accessibilityLabel={accessibilityLabel}
      accessibilityValue={{ min: 0, max, now: value }}
      style={{ height: ALTO, borderRadius: radii.pastilla, overflow: 'hidden', backgroundColor: pista }}
    >
      <View style={{ height: ALTO, width: `${proporcion * 100}%`, backgroundColor: relleno, borderRadius: radii.pastilla }} />
    </View>
  )
}
