import React from 'react'
import { ScrollView, Text } from 'react-native'
import { BottomSheet, Button } from '@/core/ui/fw'
import { TAMBIEN_SIN_MIRAR } from '@/features/jornada/textos'
import { space, typeScale, useColors } from '@/libs/theme'

interface Props {
  visible: boolean
  onAceptar: () => void
  onRechazar: () => void
}

/** Antes del pedido del sistema: para qué se usa la ubicación. Cerrarla es "Ahora no": el viaje sigue igual. */
export function PermisoGps({ visible, onAceptar, onRechazar }: Props) {
  const c = useColors()
  return (
    <BottomSheet visible={visible} onClose={onRechazar} accessibilityLabel="Ubicación del viaje">
      {/* The text scrolls so that large fonts never push the buttons off the sheet. */}
      <ScrollView style={{ flexShrink: 1 }} contentContainerStyle={{ gap: space[4] }}>
        <Text accessibilityRole="header" style={{ ...typeScale.seccion, color: c.text }}>¿Activamos la ubicación?</Text>
        <Text style={{ ...typeScale.cuerpo, color: c.textSecondary }}>
          {`Mientras dure el viaje, la oficina ve por dónde va el camión, ${TAMBIEN_SIN_MIRAR}. Si no querés, el viaje sigue igual.`}
        </Text>
      </ScrollView>
      <Button label="Activar ubicación" onPress={onAceptar} />
      <Button label="Ahora no" variant="secundario" onPress={onRechazar} />
    </BottomSheet>
  )
}
