import React from 'react'
import { Text, View } from 'react-native'
import { Check } from 'lucide-react-native'
import { radii, space, typeScale, useColors } from '@/libs/theme'
import type { TonoDePunto } from './presentacion'

/** El estado con su punto de color y su texto, como la tarjeta de la web: el color nunca va solo. */
/** La tarea hecha cambia el punto por un check gris (`conCheck`): se lee sin color. */
export function PuntoDeEstado({ tono, texto, conCheck = false }: { tono: TonoDePunto; texto: string; conCheck?: boolean }) {
  const c = useColors()
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: space[1] + 2, alignSelf: 'flex-start', backgroundColor: c.surfaceAlt, borderRadius: radii.pastilla, paddingHorizontal: space[2], paddingVertical: space[1] }}>
      {conCheck ? <View testID="check-hecha"><Check size={12} color={c.textSecondary} /></View> : <View style={{ width: 8, height: 8, borderRadius: radii.pastilla, backgroundColor: c[tono] }} />}
      <Text style={{ ...typeScale.etiquetaChip, color: c.text }}>{texto}</Text>
    </View>
  )
}
