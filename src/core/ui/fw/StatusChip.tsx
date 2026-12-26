import React from 'react'
import { Text, View } from 'react-native'
import { radii, space, typeScale, useColors, type ChipEstado } from '@/libs/theme'
import { CHIP_LABEL } from './estadoChip'

interface StatusChipProps {
  estado: ChipEstado
  /** Texto del chip; por defecto, el nombre del estado. */
  label?: string
  /** La pantalla lo pinta sobre una tarjeta teal. El relleno suave ya se lee ahí: no cambia los colores. */
  sobreTeal?: boolean
}

/** Chip de estado FWD (dirección C): relleno suave con texto del color del estado (`colors.chip`), el mismo en todas las pantallas. El estado va siempre escrito. */
export function StatusChip({ estado, label = CHIP_LABEL[estado] }: StatusChipProps) {
  const c = useColors()
  const { bg, text } = c.chip[estado]
  return (
    <View
      accessible
      accessibilityLabel={`Estado: ${label}`}
      style={{
        flexShrink: 0,
        backgroundColor: bg,
        borderRadius: radii.estado,
        minHeight: 24,
        justifyContent: 'center',
        paddingHorizontal: space[2],
        alignSelf: 'flex-start',
      }}
    >
      <Text style={[typeScale.etiqueta, { color: text }]}>{label}</Text>
    </View>
  )
}
