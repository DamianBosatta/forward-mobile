import React from 'react'
import { View } from 'react-native'
import { Button, Notice } from '@/core/ui/fw'
import { space } from '@/libs/theme'

/** El viaje sigue, pero el teléfono no deja registrar el recorrido: la oficina no ve el camión. */
export function AvisoSinRegistro({ alReintentar }: { alReintentar: () => void }) {
  return (
    <View style={{ gap: space[2] }}>
      <Notice tone="advertencia" title="No se está registrando el recorrido.">Prendé la ubicación del teléfono.</Notice>
      <Button variant="secundario" label="Reintentar" onPress={alReintentar} />
    </View>
  )
}
