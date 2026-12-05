import React from 'react'
import { Text, View } from 'react-native'
import { maxFontScale, radii, space, typeScale, useColors, type ChipEstado } from '@/libs/theme'
import { CHIP_LABEL } from './estadoChip'

interface StatusChipProps {
  estado: ChipEstado
  /** Texto del chip; por defecto, el nombre del estado. */
  label?: string
  /** Sobre una tarjeta `success` el chip `entregado` no se vería: `sobreExito` lo pasa a tinta con texto `success` (D5b: ni lima ni teal marcan estados). */
  sobreExito?: boolean
}

/** Chip de estado FWD (spec §5): píldora de relleno pleno con texto `ink`, el mismo en todas las pantallas. El estado va siempre escrito. */
export function StatusChip({ estado, label = CHIP_LABEL[estado], sobreExito = false }: StatusChipProps) {
  const c = useColors()
  const { bg, text } = sobreExito ? { bg: c.ink, text: c.success } : c.chipFill[estado]
  return (
    <View
      accessible
      accessibilityLabel={`Estado: ${label}`}
      style={{
        flexShrink: 0,
        backgroundColor: bg,
        borderRadius: radii.pastilla,
        height: 28,
        justifyContent: 'center',
        paddingHorizontal: space[3],
        alignSelf: 'flex-start',
      }}
    >
      <Text maxFontSizeMultiplier={maxFontScale} numberOfLines={1} style={[typeScale.etiqueta, { color: text }]}>{label}</Text>
    </View>
  )
}
