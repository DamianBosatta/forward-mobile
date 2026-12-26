import React from 'react'
import { View } from 'react-native'
import { Check } from 'lucide-react-native'
import { radii, useColors } from '@/libs/theme'

/** Tilde de "quedó guardado" (alta, solicitud, cobro y pago): un solo aspecto, con el color de "bien", nunca el de los botones. */
export function TildeDeExito({ testID }: { testID?: string }) {
  const c = useColors()
  return (
    <View testID={testID} style={{ width: 56, height: 56, borderRadius: radii.pastilla, backgroundColor: c.chip.entregado.bg, alignItems: 'center', justifyContent: 'center' }}>
      <Check size={28} color={c.chip.entregado.text} strokeWidth={2.5} />
    </View>
  )
}
