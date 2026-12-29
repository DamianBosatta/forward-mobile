import React from 'react'
import { Text, View } from 'react-native'
import { Check } from 'lucide-react-native'
import { ALTO_DE_PASTILLA, marcaDePastilla, maxFontScale, radii, space, typeScale, useColors } from '@/libs/theme'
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
}

/** Selector segmentado FWD: pastillas sueltas de 48, sin caja alrededor; la marca es `marcaDePastilla` y la elegida lleva tilde. */
export function Segmented<T extends string>({ options, value, onChange, accessibilityLabel }: SegmentedProps<T>) {
  const colors = useColors()

  return (
    <View
      accessibilityRole="radiogroup"
      accessibilityLabel={accessibilityLabel}
      style={{
        flexDirection: 'row',
        // Con la fuente del sistema grande las opciones no entran en una fila: pasan a la siguiente en vez de cortarse.
        flexWrap: 'wrap',
        gap: space[2],
      }}
    >
      {options.map((op) => {
        const elegido = op.value === value
        const marca = marcaDePastilla(colors, elegido)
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
              flexDirection: 'row',
              gap: space[1],
              flexShrink: 0,
              minHeight: ALTO_DE_PASTILLA,
              borderRadius: radii.pastilla,
              alignItems: 'center',
              justifyContent: 'center',
              paddingHorizontal: space[4],
              ...marca.caja,
            }}
          >
            {elegido ? <Check size={16} color={marca.texto} strokeWidth={2.5} /> : null}
            <Text
              numberOfLines={1}
              maxFontSizeMultiplier={maxFontScale}
              style={{
                ...typeScale.filaCompacta,
                color: marca.texto,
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
