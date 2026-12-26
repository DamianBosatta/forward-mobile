import React from 'react'
import { Text, View, type ViewStyle } from 'react-native'
import { Check } from 'lucide-react-native'
import { fondoElegido, radii, space, typeScale, useColors } from '@/libs/theme'
import { marcaDeHecho } from '@/core/ui/fw/marcaDeHecho'

/** Los cuatro pasos de la compra nueva, con los mismos lugares que la venta (Cliente / Productos / Carrito / Entrega). */
export const PASOS_COMPRA = ['Proveedor', 'Productos', 'Carrito', 'Recepción'] as const

export type PasoCompra = 1 | 2 | 3 | 4

export interface PasoDeAvance {
  label: string
  estado: 'hecho' | 'actual' | 'pendiente'
  /** Lo que lee el lector de pantalla del paso (el estado va escrito: el color nunca va solo). */
  accessibilityLabel: string
}

/**
 * Tarjeta de avance: neutra con línea fina, "titulo" arriba si viene y un punto por paso
 * (hecho = `marcaDeHecho` con tilde, actual = `fondoElegido`, pendiente = solo borde). La usan los pasos de la compra
 * nueva y el camino de estado del detalle de una compra.
 */
export function TarjetaDeAvance({ pasos, titulo, accessibilityLabel, style }: { pasos: PasoDeAvance[]; titulo?: string; accessibilityLabel?: string; style?: ViewStyle }) {
  const c = useColors()
  const listo = marcaDeHecho(c)
  return (
    <View testID="tarjeta-de-avance" accessibilityLabel={accessibilityLabel} style={[{ paddingHorizontal: space[4], paddingTop: space[4], paddingBottom: space[4], gap: space[3], borderRadius: radii.tarjetaGrande, backgroundColor: c.surface, borderWidth: 1, borderColor: c.border }, style]}>
      {titulo ? <Text style={{ ...typeScale.titulo, color: c.text }}>{titulo}</Text> : null}
      <View accessibilityRole="list" accessibilityLabel="Pasos" style={{ flexDirection: 'row' }}>
        {pasos.map((p, i) => {
          const actual = p.estado === 'actual'
          const hecho = p.estado === 'hecho'
          return (
            <View key={p.label} accessible accessibilityLabel={p.accessibilityLabel} accessibilityState={{ selected: actual }} style={{ flex: 1, minWidth: 0, alignItems: 'center', gap: space[1] }}>
              <View style={{ width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center', ...(actual ? fondoElegido(c, true) : hecho ? { backgroundColor: listo.fondo } : { backgroundColor: 'transparent', borderWidth: 2, borderColor: c.textSecondary }) }}>
                {hecho ? <Check size={14} color={listo.tinta} strokeWidth={3} /> : <Text style={{ ...typeScale.etiqueta, color: actual ? c.brandInk : c.textSecondary }}>{i + 1}</Text>}
              </View>
              <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} style={{ ...typeScale.etiquetaChip, alignSelf: 'stretch', textAlign: 'center', color: actual ? c.brandInk : c.textSecondary }}>{p.label}</Text>
            </View>
          )
        })}
      </View>
    </View>
  )
}

/** Tarjeta de pasos de la compra nueva: "Paso N de 4" y los cuatro pasos. */
export function PasosCompra({ paso, margen = space[4] }: { paso: PasoCompra; /** Margen lateral: 0 cuando el padre ya alinea la columna (MC-22). */ margen?: number }) {
  const pasos: PasoDeAvance[] = PASOS_COMPRA.map((nombre, i) => ({
    label: nombre,
    estado: i + 1 < paso ? 'hecho' : i + 1 === paso ? 'actual' : 'pendiente',
    accessibilityLabel: `Paso ${i + 1} de ${PASOS_COMPRA.length}: ${nombre}`,
  }))
  return <TarjetaDeAvance titulo={`Paso ${paso} de ${PASOS_COMPRA.length}`} pasos={pasos} style={{ marginHorizontal: margen, marginTop: space[2] }} />
}
