import React from 'react'
import { Text, View, type TextStyle } from 'react-native'
import { importe as cifras, maxFontScale, space, typeScale, useColors } from '@/libs/theme'
import { formatImporte } from './formatImporte'

interface TotalsRowProps {
  label: string
  importe: number | null | undefined
  /** El total: etiqueta 16/800, importe 20/800 y una línea arriba. */
  destacado?: boolean
  /**
   * `sobreLima`: dentro de la tarjeta lime, todo en `ink` y el total con una línea de 2 px (Cobro del detalle de venta).
   * `acento`: el total sin línea y con el importe en `accentText` (Neto del mes de reportes). Sin tono, lo de siempre.
   */
  tono?: 'normal' | 'sobreLima' | 'acento'
  /**
   * Tipografía y color propios del rótulo y del importe, para las filas que no son una línea de totales (la tarjeta
   * teal "A cobrar hoy" de la consola, el total con la deuda anterior). El rótulo y el importe siguen la misma regla de
   * fuente grande: el rótulo corta en dos líneas y el importe se achica a una línea.
   */
  rotuloEstilo?: TextStyle
  importeEstilo?: TextStyle
  /**
   * Tope de `maxFontScale` en el rótulo y el importe. Solo para filas de alto fijo dentro de una tarjeta (consola, cobro);
   * una fila de totales que puede crecer sigue la fuente del sistema (forward-ui mobile: el tope es para barras y chips).
   */
  limitarFuente?: boolean
}

/** Fila de totales de la lámina F4 (subtotal, flete, total). */
export function TotalsRow({ label, importe, destacado = false, tono = 'normal', rotuloEstilo, importeEstilo, limitarFuente = false }: TotalsRowProps) {
  const c = useColors()
  const tope = limitarFuente ? maxFontScale : undefined
  const sobreLima = tono === 'sobreLima'
  const acento = tono === 'acento'
  const etiqueta = destacado ? [typeScale.cuerpoDestacado, { color: sobreLima ? c.ink : c.text }]
    : sobreLima ? [typeScale.cuerpo, { color: c.ink }] : [typeScale.secundario, { color: c.textSecondary }]
  const valor = destacado ? [typeScale.titulo, { color: sobreLima ? c.ink : acento ? c.accentText : c.text }]
    : sobreLima ? [typeScale.cuerpoDestacado, { color: c.ink }] : [typeScale.secundario, { color: c.textSecondary }]
  const linea = destacado && !acento ? (sobreLima ? { borderTopWidth: 2, borderTopColor: c.ink, paddingTop: space[3] } : { borderTopWidth: 1, borderTopColor: c.border, paddingTop: space[2], marginTop: space[1] }) : null
  return (
    <View
      accessible
      accessibilityLabel={`${label}: ${formatImporte(importe)}`}
      style={[
        { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', gap: space[2] },
        linea,
      ]}
    >
      <Text maxFontSizeMultiplier={tope} style={[etiqueta, rotuloEstilo, { flexShrink: 1 }]}>{label}</Text>
      <Text
        maxFontSizeMultiplier={tope}
        numberOfLines={1}
        adjustsFontSizeToFit
        style={[valor, cifras, importeEstilo, { flexShrink: 1, textAlign: 'right' }]}
      >
        {formatImporte(importe)}
      </Text>
    </View>
  )
}
