import React, { useEffect } from 'react'
import { AccessibilityInfo, Animated, ViewStyle } from 'react-native'
import { useColors } from '@/libs/theme'

/** Receta FWD `shimmer`: el bloque `surfaceAlt` respira entre 100 % y 55 % de opacidad. */
const PULSO_ALTO = 1
const PULSO_BAJO = 0.55

interface SkeletonProps {
  width?: number | string
  height?: number | string
  borderRadius?: number
  style?: ViewStyle
}

/**
 * Un solo reloj para todos los esqueletos (MP-07): un `Animated.Value`, un bucle y un oyente de
 * accesibilidad, sin importar cuántos bloques hay en pantalla. Arranca con el primer esqueleto
 * montado y se apaga y se olvida con el último, así no queda estado de una pantalla a la otra.
 */
const reloj = {
  opacity: new Animated.Value(PULSO_BAJO),
  usuarios: 0,
  reducir: false,
  loop: null as Animated.CompositeAnimation | null,
  sub: null as { remove?: () => void } | null,
  activo: false,
}

function pararBucle() {
  reloj.loop?.stop()
  reloj.loop = null
}

function arrancarBucle() {
  pararBucle()
  reloj.loop = Animated.loop(
    Animated.sequence([
      Animated.timing(reloj.opacity, { toValue: PULSO_ALTO, duration: 800, useNativeDriver: true }),
      Animated.timing(reloj.opacity, { toValue: PULSO_BAJO, duration: 800, useNativeDriver: true }),
    ]),
  )
  reloj.loop.start()
}

/** Con Reduce Motion activado el bloque queda quieto (como `Esqueletos`). */
function fijarReducir(reducir: boolean) {
  if (reducir === reloj.reducir) return
  reloj.reducir = reducir
  if (reducir) {
    pararBucle()
    reloj.opacity.setValue(PULSO_ALTO)
  } else {
    reloj.opacity.setValue(PULSO_BAJO)
    arrancarBucle()
  }
}

function encender() {
  reloj.activo = true
  reloj.reducir = false
  reloj.opacity.setValue(PULSO_BAJO)
  arrancarBucle()
  void AccessibilityInfo.isReduceMotionEnabled?.().then((v) => { if (reloj.activo) fijarReducir(Boolean(v)) }).catch(() => {})
  reloj.sub = AccessibilityInfo.addEventListener?.('reduceMotionChanged', (v) => { if (reloj.activo) fijarReducir(Boolean(v)) }) ?? null
}

function apagar() {
  reloj.activo = false
  pararBucle()
  reloj.sub?.remove?.()
  reloj.sub = null
}

function useRelojCompartido() {
  useEffect(() => {
    if (reloj.usuarios++ === 0) encender()
    return () => { if (--reloj.usuarios === 0) apagar() }
  }, [])
}

/** Bloque que ocupa el lugar de lo que carga, con pulso compartido por todos los bloques. */
export const Skeleton = ({ width, height, borderRadius = 8, style }: SkeletonProps) => {
  const c = useColors()
  useRelojCompartido()

  return (
    <Animated.View
      style={[
        { width: width as any, height: height as any, borderRadius, backgroundColor: c.surfaceAlt, opacity: reloj.opacity },
        style,
      ]}
    />
  )
}
