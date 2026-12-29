import React from 'react'
import { Text, View } from 'react-native'
import { ArrowDown, Percent, TriangleAlert, type LucideIcon } from 'lucide-react-native'
import { ProductoIdentidad } from '@/core/ui/fw/ProductoIdentidad'
import { formatImporte, formatPorcentaje } from '@/core/ui/fw'
import { importe as cifras, maxFontScale, radii, space, typeScale, useColors } from '@/libs/theme'
import type { ConflictoDeLinea, LineaConConflicto } from '../lib/conflictos'
import { formatCantidad } from '../lib/ajustes'

interface LineaMostrable {
  id: string
  productoNombre: string
  marca?: string | null
  codigoPropio?: string | null
  cantidad: number
}

/** Rótulo del chip: dice el problema con texto, no solo con color. */
export function rotuloDeConflicto(x: ConflictoDeLinea): string {
  if (x.tipo === 'stock') return x.hay === 0 ? 'Sin stock' : 'Falta stock'
  if (x.tipo === 'margen') return 'Debajo del mínimo'
  return 'Descuento sobre el tope'
}

/** Los números del servidor que explican el conflicto; un número que no llegó no se muestra ni se inventa. */
export function numerosDeConflicto(x: ConflictoDeLinea): string | null {
  const m = x.motivo
  if (x.tipo === 'stock') {
    if (x.pidio === null || x.faltan === null || x.hay === null) return null
    return `Pidió ${formatCantidad(x.pidio)} · hay ${formatCantidad(x.hay)} · faltan ${formatCantidad(x.faltan)}`
  }
  if (x.tipo === 'margen') {
    if (m.precioEfectivo == null) return null
    const partes = [formatImporte(m.precioEfectivo)]
    if (m.precioMinimo != null) {
      partes.push(`mínimo ${formatImporte(m.precioMinimo)}`)
      const menos = m.precioMinimo - m.precioEfectivo
      if (menos > 0) partes.push(`${formatImporte(menos)} menos por unidad`)
    }
    return partes.join(' · ')
  }
  if (m.porcentajeDescuento == null) return null
  return m.topeDescuento != null
    ? `Descuento ${formatPorcentaje(m.porcentajeDescuento)} · tope ${formatPorcentaje(m.topeDescuento)}`
    : `Descuento ${formatPorcentaje(m.porcentajeDescuento)}`
}

const ICONO: Record<ConflictoDeLinea['tipo'], LucideIcon> = { stock: TriangleAlert, margen: ArrowDown, descuento: Percent }

interface Props {
  linea: LineaConConflicto<LineaMostrable>
  /** Subtotal ya formateado de la línea (con la cantidad que esté editando quien autoriza). */
  subtotal: string
  /** La cantidad editable y lo que acompañe a la línea. */
  children?: React.ReactNode
}

/**
 * Una línea que dispara la autorización (lámina «Productos con problema»): franja de 5 px a la izquierda y fondo
 * tintado (rojo = stock, ámbar = margen o descuento), la identidad del producto, un chip con ícono y texto por motivo
 * y los números que lo explican. El color nunca va solo.
 */
export function LineaConProblema({ linea, subtotal, children }: Props) {
  const c = useColors()
  const stock = linea.severidad === 'stock'
  const tono = stock ? c.chip.anulado : c.chip.porAutorizar
  const franja = stock ? c.danger : c.warning
  const d = linea.detalle
  return (
    <View
      testID={`linea-con-problema-${d.id}`}
      style={{ gap: space[2], paddingVertical: space[3], paddingHorizontal: space[4], borderLeftWidth: 5, borderLeftColor: franja, borderRadius: radii.tarjetaPlana, backgroundColor: tono.bg }}
    >
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: space[2] }}>
        <View style={{ flex: 1 }}><ProductoIdentidad nombre={d.productoNombre} marca={d.marca} codigo={d.codigoPropio} estiloNombre={typeScale.secundario} /></View>
        <Text style={[typeScale.cuerpoDestacado, cifras, { color: c.text }]}>{subtotal}</Text>
      </View>
      {linea.conflictos.map((x, i) => {
        const Icono = ICONO[x.tipo]
        const t = x.tipo === 'stock' ? c.chip.anulado : c.chip.porAutorizar
        const numeros = numerosDeConflicto(x)
        return (
          <View key={`${x.motivo.motivo}:${i}`} style={{ gap: space[1] }}>
            <View
              accessible
              accessibilityLabel={`Problema: ${rotuloDeConflicto(x)}`}
              style={{ flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', gap: space[1], borderRadius: radii.pastilla, borderWidth: 1, borderColor: t.text, paddingHorizontal: space[2], paddingVertical: 2 }}
            >
              <Icono size={14} color={t.text} strokeWidth={2.4} />
              <Text maxFontSizeMultiplier={maxFontScale} style={[typeScale.etiqueta, { color: t.text }]}>{rotuloDeConflicto(x)}</Text>
            </View>
            {numeros ? <Text style={[typeScale.secundario, cifras, { color: c.text }]}>{numeros}</Text> : null}
          </View>
        )
      })}
      {children}
    </View>
  )
}
