import React from 'react'
import { View } from 'react-native'
import { Check } from 'lucide-react-native'
import { radii, useColors } from '@/libs/theme'

/** Tilde de "quedó guardado" (venta, compra, transferencia, alta, solicitud, cobro y pago): un solo aspecto, el éxito en verde suave, nunca el teal de los botones. */
export function TildeDeExito({ testID }: { testID?: string }) {
  const { fondo, icono } = useColors().aviso.exito
  return (
    <View testID={testID} style={{ width: 56, height: 56, borderRadius: radii.pastilla, backgroundColor: fondo, alignItems: 'center', justifyContent: 'center' }}>
      <Check size={28} color={icono} strokeWidth={2.5} />
    </View>
  )
}
