import React from 'react'
import { Text, View, type TextStyle } from 'react-native'
import { maxFontScale, radii, space, typeScale, useColors } from '@/libs/theme'

export interface ProductoIdentidadProps {
  nombre: string
  marca?: string | null
  /** Código propio ("nro. de artículo"). */
  codigo?: string | null
  /** Cuántos renglones puede ocupar el nombre (por defecto 2). */
  lineasNombre?: number
  /** Estilo del nombre; por defecto el de nombres de fila (`cuerpoDestacado`). */
  estiloNombre?: TextStyle
  /** Dentro de una tarjeta teal (producto en la compra): todo el texto en `ink` y la insignia sobre un velo `ink`. */
  sobreTeal?: boolean
  /** Renglón compacto del catálogo: "Marca · código" en una línea chica y el nombre en `filaCompacta`, sin insignia de código. */
  compacto?: boolean
  /** Solo en `compacto`: marca de color junto a "Marca · código" (p. ej. "Nuevo"). */
  insignia?: React.ReactNode
}

/**
 * Identidad de un producto en cualquier fila (S2/S3): la marca chica arriba, el nombre y el código propio como
 * insignia al lado del nombre. Sin marca no hay renglón de marca; sin código no hay insignia. Es la única
 * convención de la app: no se arma a mano en cada pantalla (web: `ProductoIdentidad` de `@forward/ui`).
 */
export function ProductoIdentidad({ nombre, marca, codigo, lineasNombre = 2, estiloNombre, sobreTeal = false, compacto = false, insignia }: ProductoIdentidadProps) {
  const c = useColors()
  const marcaLimpia = marca?.trim()
  const codigoLimpio = codigo?.trim()
  if (compacto) {
    const linea = [marcaLimpia, codigoLimpio].filter(Boolean).join(' · ')
    return (
      <View style={{ flexShrink: 1, minWidth: 0 }}>
        {linea || insignia ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', columnGap: space[2] }}>
            {linea ? <Text numberOfLines={1} style={[typeScale.detalleCompacto, { color: c.textSecondary, flexShrink: 1 }]}>{linea}</Text> : null}
            {insignia}
          </View>
        ) : null}
        <Text numberOfLines={lineasNombre} style={[typeScale.filaCompacta, { color: c.text }, estiloNombre]}>{nombre}</Text>
      </View>
    )
  }
  return (
    <View style={{ flexShrink: 1, minWidth: 0, gap: space[1] }}>
      {marcaLimpia ? (
        <Text numberOfLines={1} style={[typeScale.etiqueta, { color: sobreTeal ? c.ink : c.textSecondary, textTransform: 'uppercase', letterSpacing: 0.8 }]}>
          {marcaLimpia}
        </Text>
      ) : null}
      <View style={{ flexDirection: 'row', alignItems: 'flex-start', flexWrap: 'wrap', columnGap: space[2], rowGap: space[1] }}>
        <Text numberOfLines={lineasNombre} style={[typeScale.cuerpoDestacado, { color: sobreTeal ? c.ink : c.text, flexShrink: 1 }, estiloNombre]}>
          {nombre}
        </Text>
        {codigoLimpio ? (
          <View
            accessibilityLabel={`Código ${codigoLimpio}`}
            style={{ backgroundColor: sobreTeal ? c.veilInk12 : c.surface2, borderRadius: radii.pastilla, paddingHorizontal: space[2], paddingVertical: 2, alignSelf: 'flex-start' }}
          >
            <Text maxFontSizeMultiplier={maxFontScale} style={[typeScale.etiqueta, { color: sobreTeal ? c.ink : c.textSecondary }]}>
              {codigoLimpio}
            </Text>
          </View>
        ) : null}
      </View>
    </View>
  )
}
