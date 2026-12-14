import React, { useState } from 'react'
import { View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { space } from '@/libs/theme'
import { useActualizacionPendiente } from '@/core/updates/useActualizacionPendiente'
import { Button } from './fw/Button'
import { Notice } from './fw/Notice'

/**
 * Aviso no bloqueante de versión nueva: aparece arriba cuando ya se bajó una actualización y espera a que la persona
 * toque Actualizar (recarga la app). "Ahora no" lo oculta hasta que se vuelva a abrir la app. Montado una vez en `app/_layout.tsx`.
 */
export function AvisoDeActualizacion() {
  const { pendiente, actualizar } = useActualizacionPendiente()
  const [descartado, setDescartado] = useState(false)
  const { top } = useSafeAreaInsets()
  if (!pendiente || descartado) return null

  return (
    <View
      pointerEvents="box-none"
      testID="aviso-actualizacion"
      style={{ position: 'absolute', top: top + space[2], left: space[4], right: space[4], zIndex: 50, gap: space[2] }}
    >
      <Notice tone="info">Hay una versión nueva de Forward.</Notice>
      <View style={{ flexDirection: 'row', gap: space[2] }}>
        <View style={{ flex: 1 }}>
          <Button label="Ahora no" variant="secundario" onPress={() => setDescartado(true)} />
        </View>
        <View style={{ flex: 1 }}>
          <Button label="Actualizar" onPress={actualizar} />
        </View>
      </View>
    </View>
  )
}
