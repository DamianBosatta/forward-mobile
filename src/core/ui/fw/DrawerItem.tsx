import React from 'react'
import { Text, View } from 'react-native'
import type { LucideIcon } from 'lucide-react-native'
import { marcaDeMenu, maxFontScale, radii, space, typeScale, useColors } from '@/libs/theme'
import { PressableFx } from './PressableFx'

export interface DrawerItemProps {
  label: string
  /** Sin ícono (p. ej. "Cerrar sesión"). */
  icon?: LucideIcon
  onPress: () => void
  /** Pantalla actual: marca de menú (`marcaDeMenu`), con texto, ícono y `hint` en el color del texto. */
  activa?: boolean
  /** Texto chico a la derecha (p. ej. "Solo ver"). */
  hint?: string
  /** Fila desplegada de un grupo: va sobre `surface` (en el menú de tablet, transparente) e ícono de 20. */
  hija?: boolean
  /** Menú fijo de tablet: las filas van sin ícono. */
  oscuro?: boolean
  /** Reemplaza el `accessibilityLabel` (por defecto, el rótulo). */
  accessibilityLabel?: string
  /** Contenido a la derecha del rótulo (p. ej. el chevron de un grupo). */
  derecha?: React.ReactNode
  /** Si es un grupo desplegable: se anuncia como expandido o plegado. */
  expandida?: boolean
  fondo?: string
}

/** Fila del menú lateral: 48 de alto, radio `radii.itemDeMenu`; la activa va con relleno suave y sin borde. */
export function DrawerItem({ label, icon: Icono, onPress, activa = false, hint, hija = false, oscuro = false, accessibilityLabel, derecha, expandida, fondo }: DrawerItemProps) {
  const c = useColors()
  const aux = activa ? c.text : c.textMuted
  const fondoSinElegir = fondo ?? (hija && !oscuro ? c.surface : 'transparent')
  return (
    <PressableFx
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ selected: activa, ...(expandida === undefined ? null : { expanded: expandida }) }}
      onPress={onPress}
      style={{
        minHeight: 48,
        flexDirection: 'row',
        alignItems: 'center',
        gap: space[3],
        paddingHorizontal: space[3],
        borderRadius: radii.itemDeMenu,
        ...marcaDeMenu(c, activa),
        ...(activa ? null : { backgroundColor: fondoSinElegir }),
      }}
    >
      {oscuro || !Icono ? null : <Icono size={hija ? 20 : 22} color={c.text} strokeWidth={2} />}
      <Text maxFontSizeMultiplier={maxFontScale} style={{ ...typeScale.textoFila, color: c.text, flex: 1 }}>
        {label}
      </Text>
      {hint ? <Text maxFontSizeMultiplier={maxFontScale} style={{ ...typeScale.secundario, color: aux }}>{hint}</Text> : null}
      {derecha ? <View>{derecha}</View> : null}
    </PressableFx>
  )
}
