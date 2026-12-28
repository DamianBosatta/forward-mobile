import React from 'react'
import { Text, View } from 'react-native'
import { Check } from 'lucide-react-native'
import { marcaDeContorno, space, typeScale, useColors } from '@/libs/theme'
import { marcaDeHecho } from './marcaDeHecho'
import { pesoRegular, pesoSemibold } from './tipografia'

interface Props {
  /** Nombres de los pasos, en orden (tres en los flujos de documento: p. ej. Proveedor, Productos, Confirmar). */
  nombres: readonly string[]
  /** El paso en el que está el flujo, desde 1. */
  paso: number
}

/**
 * Barra de pasos de un flujo de alta (compra nueva): un círculo por paso (hecho: `marcaDeHecho` con tilde; actual: `marcaDeContorno` con el número; pendiente: contorno)
 * y una barra entre círculo y círculo (verde de "bien" en lo hecho), sobre el fondo de la barra superior. El color nunca va solo: el hecho lleva tilde
 * y el actual, número. Misma forma que PasosVenta, que lleva sus nombres fijos.
 */
export function PasosNumerados({ nombres, paso }: Props) {
  const c = useColors()
  const ultimo = nombres.length - 1
  const listo = marcaDeHecho(c)
  // Cada paso ocupa una columna del mismo ancho (punto arriba, nombre abajo): con cuatro pasos entran en 360 de ancho
  // sin que el último quede cortado. La barra va de un punto al otro, centrada en el punto; la de relleno marca lo hecho.
  const barra = (lleno: boolean) => (
    <View style={{ flex: 1, height: 4, borderRadius: 2, backgroundColor: lleno ? listo.fondo : c.surfaceAlt }} />
  )
  return (
    <View accessibilityRole="list" accessibilityLabel="Pasos" style={{ flexDirection: 'row', paddingHorizontal: space[2], paddingTop: space[1], paddingBottom: space[3], backgroundColor: c.topBar }}>
      {nombres.map((nombre, i) => {
        const n = i + 1
        const actual = n === paso
        const hecho = n < paso
        return (
          <View key={nombre} accessible accessibilityLabel={`Paso ${n} de ${nombres.length}: ${nombre}`} accessibilityState={{ selected: actual }} style={{ flex: 1, minWidth: 0, alignItems: 'center', gap: space[1] }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', alignSelf: 'stretch' }}>
              {i > 0 ? barra(n <= paso) : <View style={{ flex: 1 }} />}
              <View style={{ width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center', ...(actual ? marcaDeContorno(c, true) : hecho ? { backgroundColor: listo.fondo } : { backgroundColor: 'transparent', borderWidth: 2, borderColor: c.textSecondary }) }}>
                {hecho ? <Check size={16} color={listo.tinta} strokeWidth={3} /> : (
                  <Text style={{ ...typeScale.etiqueta, color: actual ? c.text : c.textSecondary }}>{n}</Text>
                )}
              </View>
              {i < ultimo ? barra(n < paso) : <View style={{ flex: 1 }} />}
            </View>
            <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} style={{ ...typeScale.etiqueta, alignSelf: 'stretch', textAlign: 'center', ...(actual ? pesoSemibold : pesoRegular), color: actual ? c.text : c.onTopBar }}>{nombre}</Text>
          </View>
        )
      })}
    </View>
  )
}
