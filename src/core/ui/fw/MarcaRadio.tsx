import React from 'react'
import { View } from 'react-native'
import { Check } from 'lucide-react-native'
import { useColors } from '@/libs/theme'

interface Props {
  elegido: boolean
  /** Sin efecto en la marca: ninguna fila va ya en teal lleno. Se conserva por los llamadores actuales. */
  sobreTeal?: boolean
}

/**
 * Círculo de elección de las filas (mockups ventas-nueva-1, compras-nueva-1/2, proveedores-nuevo): vacío con contorno si no
 * está elegida; elegida = disco del botón principal con tilde `primaryFg`. Solo marca: el toque
 * es de la fila, que lleva el rol radio. El estado también va en el tilde, nunca solo en el color.
 */
export function MarcaRadio({ elegido }: Props) {
  const c = useColors()
  return (
    <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants"
      style={{ width: 24, height: 24, borderRadius: 12, alignItems: 'center', justifyContent: 'center', borderWidth: elegido ? 0 : 2, borderColor: c.borderStrong, backgroundColor: elegido ? c.primaryBg : 'transparent' }}>
      {elegido ? <Check size={14} color={c.primaryFg} strokeWidth={3} /> : null}
    </View>
  )
}
