import React from 'react'
import { View } from 'react-native'
import { space } from '@/libs/theme'
import { aplicarActualizacion, useActualizacionLista } from '@/core/updates/useActualizacionPendiente'
import { Button } from './fw/Button'
import { Notice } from './fw/Notice'

/**
 * The pending update as the first item of the Avisos inbox: stays there (even after "Ahora no" on the top banner)
 * until the person taps Actualizar, which reloads the app with the downloaded version.
 */
export function FilaActualizacion() {
  const pendiente = useActualizacionLista((s) => s.pendiente)
  if (!pendiente) return null
  return (
    <View testID="aviso-actualizacion-bandeja" style={{ gap: space[2] }}>
      <Notice tone="info">Hay una versión nueva de Forward. Tocá Actualizar para usarla.</Notice>
      <Button label="Actualizar la app" onPress={aplicarActualizacion} />
    </View>
  )
}
