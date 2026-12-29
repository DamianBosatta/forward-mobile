import React from 'react'
import { StatusBar } from 'expo-status-bar'
import { Text, View } from 'react-native'
import { Image } from 'expo-image'
import { Gesture, GestureDetector, GestureHandlerRootView } from 'react-native-gesture-handler'
import Animated, { useAnimatedStyle, useSharedValue } from 'react-native-reanimated'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { space, typeScale, useColors } from '@/libs/theme'
import { Button } from './Button'
import { Notice } from './Notice'

interface Props {
  /** La foto recién sacada (archivo local). */
  uri: string
  /** Qué mirar en esta foto: "Fijate que se vean el número, la firma y la fecha." (se le suma "Podés hacer zoom."). */
  ayuda: string
  /** Advertencia visible sobre los botones (solo el chofer la pide): qué revisar antes de tocar usar. */
  advertencia?: string
  /** Descarta la foto y vuelve a sacarla. */
  onRepetir: () => void
  /** La foto se lee bien: seguir con ella. */
  onUsar: () => void
  /** Deshabilita los dos botones mientras se sube la foto. */
  ocupado?: boolean
}

const ZOOM_MAXIMO = 4
const ZOOM_DOBLE_TOQUE = 2.5

/**
 * Paso "¿Se lee bien?" (maqueta #7 de la tanda del 13-12): la foto a pantalla completa, con zoom de pellizco, arrastre y
 * doble toque, antes de guardarla. Sirve para el remito y la foto del lugar del chofer y para el comprobante del cobro.
 * Sin animación: el zoom sigue al dedo, así que no hay nada que reducir con Reduce Motion. Quien la usa la pone dentro de
 * su `Modal` (el de la cámara ya lo es).
 */
export function VistaPreviaFoto({ uri, ayuda, advertencia, onRepetir, onUsar, ocupado = false }: Props) {
  const c = useColors()
  const { top, bottom } = useSafeAreaInsets()
  const escala = useSharedValue(1)
  const escalaBase = useSharedValue(1)
  const x = useSharedValue(0)
  const y = useSharedValue(0)
  const xBase = useSharedValue(0)
  const yBase = useSharedValue(0)

  const reiniciar = () => {
    'worklet'
    escala.value = 1
    escalaBase.value = 1
    x.value = 0
    y.value = 0
    xBase.value = 0
    yBase.value = 0
  }

  const pellizco = Gesture.Pinch()
    .onUpdate((e) => {
      escala.value = Math.min(ZOOM_MAXIMO, Math.max(1, escalaBase.value * e.scale))
    })
    .onEnd(() => {
      escalaBase.value = escala.value
      if (escala.value <= 1) reiniciar()
    })
  const arrastre = Gesture.Pan()
    .minPointers(1)
    .onUpdate((e) => {
      if (escala.value <= 1) return
      x.value = xBase.value + e.translationX
      y.value = yBase.value + e.translationY
    })
    .onEnd(() => {
      xBase.value = x.value
      yBase.value = y.value
    })
  const dobleToque = Gesture.Tap()
    .numberOfTaps(2)
    .onEnd(() => {
      if (escala.value > 1) {
        reiniciar()
      } else {
        escala.value = ZOOM_DOBLE_TOQUE
        escalaBase.value = ZOOM_DOBLE_TOQUE
      }
    })
  const gesto = Gesture.Simultaneous(pellizco, arrastre, dobleToque)

  const estilo = useAnimatedStyle(() => ({
    transform: [{ translateX: x.value }, { translateY: y.value }, { scale: escala.value }],
  }))

  return (
    <GestureHandlerRootView style={{ flex: 1, backgroundColor: c.panelOscuro, paddingTop: top, paddingBottom: bottom }}>
      {/* Dark panel in both themes: light system icons while it is shown. */}
      <StatusBar style="light" />
      <View accessibilityRole="header" style={{ paddingHorizontal: space[4], paddingVertical: space[3], gap: space[1] }}>
        <Text style={{ ...typeScale.seccion, color: c.onPanelOscuroStrong }}>¿Se lee bien?</Text>
        <Text style={{ ...typeScale.cuerpo, color: c.onPanelOscuroStrong }}>{`${ayuda} Podés hacer zoom.`}</Text>
      </View>
      <GestureDetector gesture={gesto}>
        <View style={{ flex: 1, overflow: 'hidden' }} accessibilityLabel="Foto para revisar" accessibilityHint="Pellizcá o tocá dos veces para acercar">
          <Animated.View style={[{ flex: 1 }, estilo]}>
            <Image source={{ uri }} contentFit="contain" style={{ flex: 1 }} accessibilityLabel="Foto sacada" />
          </Animated.View>
        </View>
      </GestureDetector>
      {advertencia ? (
        <View style={{ paddingHorizontal: space[4], paddingTop: space[3] }}>
          <Notice tone="advertencia" testID="advertencia-foto">{advertencia}</Notice>
        </View>
      ) : null}
      <View style={{ flexDirection: 'row', gap: space[3], padding: space[4] }}>
        <View style={{ flex: 1 }}>
          <Button label="Repetir" variant="secundario" disabled={ocupado} onPress={onRepetir} />
        </View>
        <View style={{ flex: 1 }}>
          <Button label="Se ve bien, usar" loading={ocupado} disabled={ocupado} onPress={onUsar} />
        </View>
      </View>
    </GestureHandlerRootView>
  )
}
