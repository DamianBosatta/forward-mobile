import React, { useEffect } from 'react'
import { Text, View } from 'react-native'
import { ShoppingCart, type LucideIcon } from 'lucide-react-native'
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated'
import { maxFontScale, radii, shadowMd, space, typeScale, useColors, useIsDark } from '@/libs/theme'
import { PressableFx } from './PressableFx'

/** Diámetro del botón central: spec FWD (`.tcenter .cb`, 84). */
export const DIAMETRO_NUEVA_VENTA = 84
const PADDING_ETIQUETA = 2
/** Height of the bottom bar's pill and its air from the bottom edge when it carries this button. */
export const ALTO_PASTILLA = 66
export const AIRE_CON_CENTRO = 12
/** How far above the bar's bottom edge the circle starts: the air minus what the circle sticks out below the pill. */
export const BASE_DEL_CIRCULO = AIRE_CON_CENTRO - (DIAMETRO_NUEVA_VENTA - ALTO_PASTILLA) / 2
/** Label height at the largest font scale the app allows. */
const ALTO_ETIQUETA = Math.ceil(typeScale.etiqueta.lineHeight * maxFontScale) + PADDING_ETIQUETA * 2
/**
 * Height of the bottom bar with the centre button: circle and label both inside it. The label must not stick out over
 * the list above (it hid amounts), and Android gives no touches outside the parent.
 */
export const ALTO_BARRA_CON_CENTRO = BASE_DEL_CIRCULO + DIAMETRO_NUEVA_VENTA + space[1] + ALTO_ETIQUETA

/** Token `halo` de la spec §6: anillo que crece de 0.9 a 1.5 y se apaga, 1.8 s, infinito. */
export const HALO = { desde: 0.9, hasta: 1.5, opacidadInicial: 0.45, duracion: 1800 } as const

interface Props {
  onPress: () => void
  /** Lo que abre el botón ("Nueva compra", "Nuevo cliente"…): se ve sobre el círculo y es su nombre accesible. */
  label?: string
  /** Ícono del círculo (por defecto el carrito de "Nueva venta"). */
  icon?: LucideIcon
}

/**
 * El botón de acción contextual al centro de la barra inferior ("Nueva venta" por defecto): círculo de 84 con el ícono
 * (`fabBg` con ícono `onFab`), un halo que respira y la etiqueta corta de lo que abre, encima. Con Reduce Motion el
 * halo no se anima ni se dibuja. Quien lo monta decide si el usuario puede hacer la acción; sin permiso no se renderiza.
 */
export function NuevaVentaCentral({ onPress, label = 'Nueva venta', icon: Icono = ShoppingCart }: Props) {
  const c = useColors()
  const sombra = shadowMd[useIsDark() ? 'dark' : 'light']
  const reducido = useReducedMotion()
  const t = useSharedValue(0)
  useEffect(() => {
    if (reducido) return
    t.value = 0
    t.value = withRepeat(withTiming(1, { duration: HALO.duracion, easing: Easing.out(Easing.ease) }), -1, false)
  }, [reducido, t])
  const halo = useAnimatedStyle(() => ({
    transform: [{ scale: HALO.desde + (HALO.hasta - HALO.desde) * t.value }],
    opacity: HALO.opacidadInicial * (1 - t.value),
  }))
  return (
    <View style={{ alignItems: 'center', justifyContent: 'center' }}>
      {reducido ? null : (
        <Animated.View
          testID="nueva-venta-halo"
          pointerEvents="none"
          style={[
            { position: 'absolute', width: DIAMETRO_NUEVA_VENTA, height: DIAMETRO_NUEVA_VENTA, borderRadius: radii.pastilla, borderWidth: 3, borderColor: c.fabBg },
            halo,
          ]}
        />
      )}
      {/* Etiqueta visible sobre el círculo (decorativa para el lector: el botón ya se llama igual). No toma toques. */}
      <View
        pointerEvents="none"
        importantForAccessibility="no-hide-descendants"
        testID="nueva-venta-etiqueta"
        style={{ position: 'absolute', bottom: DIAMETRO_NUEVA_VENTA + space[1], left: -space[12], right: -space[12], alignItems: 'center' }}
      >
        <View style={{ paddingHorizontal: space[2], paddingVertical: PADDING_ETIQUETA, borderRadius: radii.pastilla, backgroundColor: c.surface }}>
          <Text numberOfLines={1} maxFontSizeMultiplier={maxFontScale} style={{ ...typeScale.etiqueta, color: c.text }}>
            {label}
          </Text>
        </View>
      </View>
      <PressableFx
        accessibilityRole="button"
        accessibilityLabel={label}
        onPress={onPress}
        android_ripple={{ color: c.ink, foreground: true }}
        style={[
          {
            width: DIAMETRO_NUEVA_VENTA,
            height: DIAMETRO_NUEVA_VENTA,
            borderRadius: radii.pastilla,
            backgroundColor: c.fabBg,
            alignItems: 'center',
            justifyContent: 'center',
            overflow: 'hidden',
          },
          sombra,
        ]}
      >
        <Icono size={44} strokeWidth={2.25} color={c.onFab} />
      </PressableFx>
    </View>
  )
}
