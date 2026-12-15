import React from 'react'
import { Text, View } from 'react-native'
import { maxFontScale, space, typeScale, useColors } from '@/libs/theme'

/** Encabezado de grupo del catálogo: la marca en mayúsculas y cuántos productos tiene (maqueta aprobada, catálogo B). */
export function EncabezadoDeMarca({ marca, cuenta }: { marca: string; cuenta: number }) {
  const c = useColors()
  return (
    <View
      accessible
      accessibilityRole="header"
      accessibilityLabel={`${marca}, ${cuenta} ${cuenta === 1 ? 'producto' : 'productos'}`}
      style={{ minHeight: 40, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space[2], paddingHorizontal: space[3], backgroundColor: c.surfaceAlt }}
    >
      <Text numberOfLines={1} maxFontSizeMultiplier={maxFontScale} style={[typeScale.etiqueta, { color: c.textSecondary, textTransform: 'uppercase', letterSpacing: 0.8, flexShrink: 1 }]}>{marca}</Text>
      <Text maxFontSizeMultiplier={maxFontScale} style={[typeScale.etiqueta, { color: c.textSecondary }]}>{cuenta}</Text>
    </View>
  )
}
