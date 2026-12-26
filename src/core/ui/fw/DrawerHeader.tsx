import React from 'react'
import { Text, View } from 'react-native'
import { fondoElegido, maxFontScale, radii, space, typeScale, useColors } from '@/libs/theme'

interface Props {
  iniciales: string
  nombre: string
  rol?: string
  /** Menú fijo de tablet: el nombre puede ocupar tres líneas. */
  oscuro?: boolean
  /** Margen superior del sistema (barra de estado). */
  insetSuperior?: number
}

/** Cabecera del menú lateral: avatar en relleno suave, nombre y rol, sobre el fondo del panel. */
export function DrawerHeader({ iniciales, nombre, rol, oscuro = false, insetSuperior = 0 }: Props) {
  const c = useColors()
  return (
    <View style={{ paddingTop: insetSuperior + space[4], paddingBottom: space[2], paddingHorizontal: space[4], flexDirection: 'row', alignItems: 'center', gap: space[3] }}>
      <View style={{ width: 44, height: 44, borderRadius: radii.pastilla, ...fondoElegido(c, true), alignItems: 'center', justifyContent: 'center' }}>
        <Text style={{ ...typeScale.cuerpoDestacado, color: c.brandInk }}>{iniciales}</Text>
      </View>
      {/* Tablet: a 42-character name needs three lines in the wider type; the phone drawer keeps two. */}
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text numberOfLines={oscuro ? 3 : 2} maxFontSizeMultiplier={maxFontScale} style={{ ...typeScale.seccion, color: c.text }}>
          {nombre}
        </Text>
        {rol ? (
          <Text numberOfLines={2} maxFontSizeMultiplier={maxFontScale} style={{ ...typeScale.secundario, color: c.textMuted }}>
            {rol}
          </Text>
        ) : null}
      </View>
    </View>
  )
}
