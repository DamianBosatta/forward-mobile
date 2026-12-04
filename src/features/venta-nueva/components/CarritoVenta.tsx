import React from 'react'
import { ProductoIdentidad } from '@/core/ui/fw/ProductoIdentidad'
import { ScrollView, Text, View } from 'react-native'
import { ShoppingCart } from 'lucide-react-native'
import { space, typeScale, importe, useColors } from '@/libs/theme'
import { Button, PieFijo, formatImporte } from '@/core/ui/fw'
import { plural } from '@/core/ui/plural'
import { precioServidor, resumenCarrito, subtotalLinea, totalEstimado, type LineaCarrito } from '../lib/carrito'

interface CarritoProps {
  lineas: LineaCarrito[]
  onVerVenta: () => void
}

const ROTULO = 'Total estimado'
const textoProductos = (n: number) => plural(n, 'producto', 'productos')

/** Teléfono: barra fija abajo con el total estimado, productos y bultos, y "Ver carrito" (lámina CalleCatalogo). */
export function CarritoFlotante({ lineas, onVerVenta }: CarritoProps) {
  const c = useColors()
  // La lámina la dibuja siempre: sin productos queda en 0 y "Ver carrito" no responde.
  const vacio = lineas.length === 0
  const total = formatImporte(totalEstimado(lineas))
  return (
    <PieFijo testID="carrito-barra" relleno={space[3]}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space[3] }}>
        <View style={{ flex: 1 }}>
          <Text style={{ ...typeScale.secundario, color: c.textSecondary }}>{resumenCarrito(lineas)}</Text>
          <Text style={{ ...typeScale.secundario, color: c.textSecondary }}>{ROTULO}</Text>
        </View>
        <Text testID="carrito-total" style={{ ...typeScale.titulo, ...importe, color: c.text }}>{total}</Text>
      </View>
      {/* La lámina la dibuja siempre: sin productos queda en 0 y "Ver carrito" no responde. */}
      <Button size="lg" icon={ShoppingCart} label="Ver carrito" accessibilityLabel={`Ver carrito: ${textoProductos(lineas.length)}, ${ROTULO.toLowerCase()} ${total}`} disabled={vacio} onPress={onVerVenta} />
    </PieFijo>
  )
}

/** Tablet horizontal: carrito fijo a la derecha con las líneas y el total estimado (lámina TabCatalogo). */
export function CarritoPanel({ lineas, onVerVenta }: CarritoProps) {
  const c = useColors()
  return (
    <View testID="carrito-panel" style={{ width: 360, borderLeftWidth: 1, borderLeftColor: c.border, backgroundColor: c.surface, padding: space[4], gap: space[3] }}>
      <Text style={{ ...typeScale.seccion, color: c.text }}>{`Carrito · ${textoProductos(lineas.length)}`}</Text>
      <ScrollView style={{ flex: 1 }} contentContainerStyle={{ gap: space[3] }}>
        {lineas.length === 0 && <Text style={{ ...typeScale.secundario, color: c.textSecondary }}>Todavía no agregaste productos.</Text>}
        {lineas.map((l) => (
          <View key={l.productoId} style={{ flexDirection: 'row', justifyContent: 'space-between', gap: space[2] }}>
            <View style={{ flex: 1 }}>
              <ProductoIdentidad nombre={l.producto.nombre} marca={l.producto.marca} codigo={l.producto.codigoPropio} />
              <Text style={{ ...typeScale.secundario, ...importe, color: c.textSecondary }}>
                {`${l.cantidad} × ${formatImporte(precioServidor(l.producto))}`}
              </Text>
            </View>
            <Text style={{ ...typeScale.cuerpoDestacado, ...importe, color: c.text }}>{formatImporte(subtotalLinea(l))}</Text>
          </View>
        ))}
      </ScrollView>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' }}>
        <Text style={{ ...typeScale.cuerpoDestacado, color: c.text }}>{ROTULO}</Text>
        <Text testID="carrito-total" style={{ ...typeScale.titulo, ...importe, color: c.text }}>{formatImporte(totalEstimado(lineas))}</Text>
      </View>
      <Text style={{ ...typeScale.secundario, color: c.textSecondary }}>El total final lo calcula el sistema al guardar.</Text>
      <Button label="Ver carrito" onPress={onVerVenta} disabled={lineas.length === 0} />
    </View>
  )
}
