import React from 'react'
import { View } from 'react-native'
import { Check } from 'lucide-react-native'
import { radii, useColors } from '@/libs/theme'
import { marcaDeHecho } from './marcaDeHecho'

/** Tilde de "quedó guardado" (venta, compra, transferencia, alta, solicitud, cobro y pago): un solo aspecto, el círculo de `marcaDeHecho` con tilde, nunca el verde de los botones. */
export function TildeDeExito({ testID }: { testID?: string }) {
  const { fondo, tinta } = marcaDeHecho(useColors())
  return (
    <View testID={testID} style={{ width: 56, height: 56, borderRadius: radii.pastilla, backgroundColor: fondo, alignItems: 'center', justifyContent: 'center' }}>
      <Check size={28} color={tinta} strokeWidth={3} />
    </View>
  )
}
