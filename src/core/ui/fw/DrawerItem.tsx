import React from 'react'
import { Text, View } from 'react-native'
import type { LucideIcon } from 'lucide-react-native'
import { BORDE_ELEGIDO, fondoElegido, maxFontScale, radii, space, typeScale, useColors } from '@/libs/theme'
import { PressableFx } from './PressableFx'

export interface DrawerItemProps {
  label: string
  /** Sin ícono (p. ej. "Cerrar sesión"). */
  icon?: LucideIcon
  onPress: () => void
  /** Pantalla actual: marca de "elegido" (`fondoElegido`) con texto e ícono `brandInk`. */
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

/** Fila del menú lateral (FWD, lote drawer): 44 de alto, radio 22, activa con relleno suave y contorno teal. */
export function DrawerItem({ label, icon: Icono, onPress, activa = false, hint, hija = false, oscuro = false, accessibilityLabel, derecha, expandida, fondo }: DrawerItemProps) {
  const c = useColors()
  const color = activa ? c.brandInk : c.text
  const aux = activa ? color : c.textMuted
  const fondoSinElegir = fondo ?? (hija && !oscuro ? c.surface : 'transparent')
  return (
    <PressableFx
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ selected: activa, ...(expandida === undefined ? null : { expanded: expandida }) }}
      onPress={onPress}
      style={{
        minHeight: 44,
        flexDirection: 'row',
        alignItems: 'center',
        gap: space[3],
        paddingHorizontal: space[3] - BORDE_ELEGIDO,
        borderRadius: radii.fila,
        ...fondoElegido(c, activa, fondoSinElegir),
      }}
    >
      {oscuro || !Icono ? null : <Icono size={hija ? 20 : 22} color={color} strokeWidth={2} />}
      <Text maxFontSizeMultiplier={maxFontScale} style={{ ...typeScale.textoFila, color, flex: 1 }}>
        {label}
      </Text>
      {hint ? <Text maxFontSizeMultiplier={maxFontScale} style={{ ...typeScale.secundario, color: aux }}>{hint}</Text> : null}
      {derecha ? <View>{derecha}</View> : null}
    </PressableFx>
  )
}
