import React from 'react'
import { View } from 'react-native'
import { marcaDeContorno, radii, space, useColors } from '@/libs/theme'
import { marcaDeHecho } from '@/core/ui/fw/marcaDeHecho'

interface Props {
  /** Paso actual, desde 1. */
  numero: number
  total: number
}

/**
 * Los pasos de la entrega como segmentos bajo la barra superior (chofer-03 a chofer-05): hechos en el verde de "bien", el
 * actual con contorno (`marcaDeContorno`) y los que faltan en `surfaceAlt`. Es un refuerzo visual:
 * "Paso N de M" ya está escrito en el subtítulo de la barra.
 */
export function PasosDeEntrega({ numero, total }: Props) {
  const c = useColors()
  return (
    <View
      testID="pasos-de-entrega"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{ flexDirection: 'row', gap: space[2], paddingHorizontal: space[4], paddingTop: space[1] }}
    >
      {Array.from({ length: total }, (_, i) => (
        <View
          key={i}
          style={{ flex: 1, height: 10, borderRadius: radii.pastilla, ...marcaDeContorno(c, i + 1 === numero, i + 1 < numero ? marcaDeHecho(c).fondo : c.surfaceAlt) }}
        />
      ))}
    </View>
  )
}
