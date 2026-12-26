import React from 'react'
import { Text, View } from 'react-native'
import { Check } from 'lucide-react-native'
import { BORDE_ELEGIDO, fondoElegido, maxFontScale, radii, space, typeScale, useColors } from '@/libs/theme'
import { PressableFx } from './PressableFx'

export interface SegmentedOption<T extends string> {
  value: T
  label: string
}

interface SegmentedProps<T extends string> {
  options: SegmentedOption<T>[]
  value: T
  onChange: (value: T) => void
  accessibilityLabel: string
  /** `sobreTeal`: dentro de una tarjeta teal (producto en la compra): píldora `ink`; el elegido se marca igual que siempre. */
  tono?: 'normal' | 'sobreTeal'
}

/** Selector segmentado FWD: píldora `surfaceAlt` sin borde ni sombra; el elegido lleva la marca de "elegido" (`fondoElegido`) y tilde. Variante `sobreTeal`: píldora `ink`. */
export function Segmented<T extends string>({ options, value, onChange, accessibilityLabel, tono = 'normal' }: SegmentedProps<T>) {
  const colors = useColors()
  const sobreTeal = tono === 'sobreTeal'
  const fondo = sobreTeal ? colors.ink : colors.surfaceAlt
  const textoComun = sobreTeal ? colors.onPanelOscuro : colors.textMuted

  return (
    <View
      accessibilityRole="radiogroup"
      accessibilityLabel={accessibilityLabel}
      style={{
        flexDirection: 'row',
        // Con la fuente del sistema grande las opciones no entran en una fila: pasan a la siguiente en vez de cortarse.
        flexWrap: 'wrap',
        gap: space[1],
        padding: space[1],
        backgroundColor: fondo,
        borderRadius: radii.segmento,
      }}
    >
      {options.map((op) => {
        const elegido = op.value === value
        return (
          <PressableFx
            key={op.value}
            onPress={() => {
              if (!elegido) onChange(op.value)
            }}
            accessibilityRole="radio"
            accessibilityLabel={op.label}
            accessibilityState={{ selected: elegido, checked: elegido }}
            style={{
              flexGrow: 1,
              flexDirection: 'row',
              gap: space[1],
              flexShrink: 0,
              minHeight: 44,
              borderRadius: radii.segmentoInterno,
              alignItems: 'center',
              justifyContent: 'center',
              paddingHorizontal: space[1] - BORDE_ELEGIDO,
              ...fondoElegido(colors, elegido),
            }}
          >
            {elegido ? <Check size={16} color={colors.brandInk} strokeWidth={2.5} /> : null}
            <Text
              numberOfLines={1}
              maxFontSizeMultiplier={maxFontScale}
              style={{
                ...(elegido ? typeScale.cuerpoDestacado : typeScale.cuerpo),
                color: elegido ? colors.brandInk : textoComun,
              }}
            >
              {op.label}
            </Text>
          </PressableFx>
        )
      })}
    </View>
  )
}
