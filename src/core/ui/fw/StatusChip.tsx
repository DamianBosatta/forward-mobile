import React from 'react'
import { Text, View } from 'react-native'
import { Check } from 'lucide-react-native'
import { radii, space, typeScale, useColors, type ChipEstado } from '@/libs/theme'
import { CHIP_LABEL } from './estadoChip'
import { marcaDeHecho } from './marcaDeHecho'

interface StatusChipProps {
  estado: ChipEstado
  /** Texto del chip; por defecto, el nombre del estado. */
  label?: string
  /** Lo ya hecho (entregado, alcanza): etiqueta neutra con el círculo de `marcaDeHecho`, en vez del color del estado. */
  hecho?: boolean
}

/** Chip de estado FWD (dirección C): relleno suave con texto del color del estado (`colors.chip`), el mismo en todas las pantallas. El estado va siempre escrito. */
export function StatusChip({ estado, label = CHIP_LABEL[estado], hecho = false }: StatusChipProps) {
  const c = useColors()
  const { bg, text } = hecho ? { bg: c.surfaceAlt, text: c.text } : c.chip[estado]
  const listo = marcaDeHecho(c)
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
        ...(hecho ? { flexDirection: 'row', alignItems: 'center', gap: space[1] } : null),
        paddingHorizontal: space[2],
        alignSelf: 'flex-start',
      }}
    >
      {hecho ? (
        <View testID="chip-marca-hecho" style={{ width: 16, height: 16, borderRadius: radii.pastilla, backgroundColor: listo.fondo, alignItems: 'center', justifyContent: 'center' }}>
          <Check size={11} color={listo.tinta} strokeWidth={4} />
        </View>
      ) : null}
      {/* En una sola línea: en pantallas de densidad 2 Android parte «Hay stock» por una fracción de píxel y queda «Hay». */}
      <Text numberOfLines={1} style={[typeScale.etiqueta, { color: text }]}>{label}</Text>
    </View>
  )
}
