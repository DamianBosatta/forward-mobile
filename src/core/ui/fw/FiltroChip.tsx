import React from 'react'
import { Text, View } from 'react-native'
import { Check } from 'lucide-react-native'
import { ALTO_DE_PASTILLA, marcaDePastilla, maxFontScale, radii, space, typeScale, useColors } from '@/libs/theme'
import { PressableFx } from './PressableFx'

interface FiltroChipProps {
  label: string
  activo: boolean
  onPress: () => void
  /** Sobre la barra superior: mismas pastillas, sin tilde. */
  oscuro?: boolean
  /** 'button' (por defecto): filtro que se prende y apaga; 'radio': uno de un grupo excluyente; 'checkbox': uno de varios. */
  rol?: 'button' | 'radio' | 'checkbox'
  /** Lo que oye el lector, si no es el mismo texto. */
  accessibilityLabel?: string
  /** Tilde delante del activo (por defecto sí: el color nunca va solo). */
  conTilde?: boolean
  /** Etiqueta en una sola línea (por defecto no: el texto puede partirse). Para filtros de etiqueta corta junto a otros. */
  unaLinea?: boolean
}

/** Chip de filtro y de opción de formularios (48 de alto, pastilla): la marca es `marcaDePastilla` y el activo lleva tilde. */
export function FiltroChip({ label, activo, onPress, oscuro = false, rol = 'button', accessibilityLabel, conTilde = true, unaLinea = false }: FiltroChipProps) {
  const c = useColors()
  const marca = marcaDePastilla(c, activo)
  return (
    <PressableFx
      onPress={onPress}
      accessibilityRole={rol}
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={rol === 'button' ? { selected: activo } : { selected: activo, checked: activo }}
      android_ripple={{ color: c.border }}
      style={{
        minHeight: ALTO_DE_PASTILLA,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: space[1],
        paddingHorizontal: space[4],
        ...(unaLinea ? { flexShrink: 0 } : null),
        borderRadius: radii.pastilla,
        ...marca.caja,
      }}
    >
      {activo && !oscuro && conTilde ? <View testID="chip-tilde"><Check size={16} color={marca.texto} strokeWidth={2.5} /></View> : null}
      <Text maxFontSizeMultiplier={maxFontScale} numberOfLines={unaLinea ? 1 : undefined} style={[typeScale.filaCompacta, { color: marca.texto }, unaLinea ? { flexShrink: 0 } : null]}>{label}</Text>
    </PressableFx>
  )
}
