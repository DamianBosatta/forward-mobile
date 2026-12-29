import React from 'react'
import { Text, View } from 'react-native'
import { Check } from 'lucide-react-native'
import type { LucideIcon } from 'lucide-react-native'
import { GROSOR_CONTORNO, marcaDeContorno, maxFontScale, radii, space, typeScale, useColors } from '@/libs/theme'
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
 * (`.optc`): `surface`; la elegida lleva contorno (`marcaDeContorno`) y tilde, nunca solo color. Es un radio: el estado va en `accessibilityState.checked`.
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
        paddingHorizontal: space[4] - GROSOR_CONTORNO,
        paddingVertical: space[3] - GROSOR_CONTORNO,
        borderRadius: radii.contorno,
        ...marcaDeContorno(c, selected, c.surface),
      }}
    >
      {Icono ? <Icono size={minHeight > 100 ? 40 : 28} color={c.text} strokeWidth={2.5} /> : null}
      <View style={{ flex: 1 }}>
        <Text maxFontSizeMultiplier={maxFontScale} style={{ ...(minHeight > 100 ? typeScale.tituloTarjeta : typeScale.seccionGrande), color: c.text }}>{label}</Text>
        {detail ? <Text maxFontSizeMultiplier={maxFontScale} style={{ ...typeScale.secundario, color: c.textMuted }}>{detail}</Text> : null}
      </View>
      {selected ? <Check size={28} color={c.text} strokeWidth={3} /> : null}
    </PressableFx>
  )
}
