import React from 'react'
import { Text } from 'react-native'
import { BottomSheet, Button } from '@/core/ui/fw'
import { typeScale, useColors } from '@/libs/theme'

interface Props {
  visible: boolean
  onAbrirAjustes: () => void
  onAhoraNo: () => void
}

/** Una sola vez por teléfono (Android): sin batería "Sin restricciones" el sistema puede cortar la ubicación con la app en segundo plano. */
export function AvisoBateria({ visible, onAbrirAjustes, onAhoraNo }: Props) {
  const c = useColors()
  return (
    <BottomSheet visible={visible} onClose={onAhoraNo} accessibilityLabel="Batería del teléfono">
      <Text accessibilityRole="header" style={{ ...typeScale.seccion, color: c.text }}>Para que la oficina vea el camión</Text>
      <Text style={{ ...typeScale.cuerpo, color: c.textSecondary }}>
        Dejá la batería de Forward en «Sin restricciones». Si el teléfono la limita, puede cortar la ubicación con la app en segundo plano.
      </Text>
      <Button label="Abrir ajustes" onPress={onAbrirAjustes} />
      <Button label="Ahora no" variant="secundario" onPress={onAhoraNo} />
    </BottomSheet>
  )
}
