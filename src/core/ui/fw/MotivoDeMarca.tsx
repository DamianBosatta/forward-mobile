import React from 'react'
import { View } from 'react-native'
import Svg, { Polygon } from 'react-native-svg'
import { space, useColors } from '@/libs/theme'

/** Triángulo del logo, en el teal de marca, sobre el borde derecho de la tarjeta (que lo recorta). Decorativo. */
export function MotivoDeMarca() {
  const c = useColors()
  return (
    <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ position: 'absolute', right: 0, top: 0, bottom: 0, width: space[8] * 2 }}>
      <Svg width="100%" height="100%" viewBox="0 0 1 1" preserveAspectRatio="none">
        <Polygon points="1,0 1,1 0,1" fill={c.brand} />
      </Svg>
    </View>
  )
}
