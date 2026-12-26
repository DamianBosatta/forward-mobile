import React from 'react'
import { Text, View } from 'react-native'
import { Check } from 'lucide-react-native'
import type { LucideIcon } from 'lucide-react-native'
import { BORDE_ELEGIDO, fondoElegido, maxFontScale, radii, space, typeScale, useColors } from '@/libs/theme'
import { PressableFx } from './PressableFx'

interface Props {
  label: string
  /** Segunda línea ("Te dan plata, calculamos el vuelto"). */
  detail?: string
  icon?: LucideIcon
  selected?: boolean
  /** Alto mínimo: 76 para listas de opciones, 132 para el sí/no de una pregunta. */
  minHeight?: number
  disabled?: boolean
  onPress: () => void
  accessibilityLabel?: string
}

/**
 * Opción grande de la consola del chofer (lámina chofer-03/04): se toca con una mano y al sol. Spec FWD
 * (`.optc`): `surface`; la elegida lleva la marca de "elegido" (`fondoElegido`) y tilde, nunca solo color. Es un radio: el estado va en `accessibilityState.checked`.
 */
export function OptionCard({ label, detail, icon: Icono, selected = false, minHeight = 76, disabled = false, onPress, accessibilityLabel }: Props) {
  const c = useColors()
  return (
    <PressableFx
      onPress={disabled ? undefined : onPress}
      disabled={disabled}
      accessibilityRole="radio"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ checked: selected, disabled }}
      style={{
        minHeight,
        flexDirection: 'row',
        alignItems: 'center',
        gap: space[3],
        paddingHorizontal: space[4] - BORDE_ELEGIDO,
        paddingVertical: space[3] - BORDE_ELEGIDO,
        borderRadius: minHeight > 100 ? radii.tarjetaGrande : radii.tile,
        ...fondoElegido(c, selected, c.surface),
        ...(selected ? null : { borderColor: c.border }),
      }}
    >
      {Icono ? <Icono size={minHeight > 100 ? 40 : 28} color={selected ? c.brandInk : c.text} strokeWidth={2.5} /> : null}
      <View style={{ flex: 1 }}>
        <Text maxFontSizeMultiplier={maxFontScale} style={{ ...(minHeight > 100 ? typeScale.tituloTarjeta : typeScale.seccionGrande), color: selected ? c.brandInk : c.text }}>{label}</Text>
        {detail ? <Text maxFontSizeMultiplier={maxFontScale} style={{ ...typeScale.secundario, color: selected ? c.brandInk : c.textMuted }}>{detail}</Text> : null}
      </View>
      {selected ? <Check size={28} color={c.brandInk} strokeWidth={3} /> : null}
    </PressableFx>
  )
}
