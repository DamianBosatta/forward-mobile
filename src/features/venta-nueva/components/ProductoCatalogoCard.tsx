import React from 'react'
import { ProductoIdentidad } from '@/core/ui/fw/ProductoIdentidad'
import { Image } from 'expo-image'
import { Pressable, Text, View } from 'react-native'
import { ChevronRight, Package, Plus } from 'lucide-react-native'
import { maxFontScale, radii, space, typeScale, importe, useColors } from '@/libs/theme'
import { formatImporte } from '@/core/ui/fw'
import type { ForwardColors } from '@/libs/theme'
import type { CatalogoStockItem } from '@/libs/api-client'
import { cantidadEnPresentacion, precioServidor, stockDeTarjeta, type LineaCarrito } from '../lib/carrito'
import { mostrarNumero } from '../lib/linea'
import { presentacionDe, rotuloPresentacion } from '../lib/presentacion'
import { urlMiniaturaDeProducto } from '@/features/catalogo/lib/miniaturaDeProducto'

interface ProductoCatalogoCardProps {
  producto: CatalogoStockItem
  /** Cantidad en el carrito, en unidades (0 = no está). */
  cantidad: number
  /** Ve cantidades de stock (capacidad CAP_VER_CANTIDADES_STOCK); si no, solo "Hay stock / Sin stock". */
  verCantidades: boolean
  /** La línea del carrito de este producto: el renglón dice cuántas unidades lleva. */
  linea?: LineaCarrito
  /** Hay conexión al stock en vivo: la línea de stock agrega "· ahora". */
  enVivo?: boolean
  onElegirFragancias?: (productoId: string) => void
  /** Abre la pantalla de cantidad y oferta: tocar el renglón o el "+". Ahí se edita cantidad, "Se vende por" y descuento. */
  onAbrirOferta: (producto: CatalogoStockItem) => void
}

/**
 * Renglón compacto del catálogo de venta (maqueta aprobada, búsqueda compacta): foto de 56, marca y código, nombre,
 * stock con texto, precio y un "+" redondo (o la pastilla lima con lo que ya lleva). Todo el renglón abre la pantalla de
 * cantidad; con fragancias abre el selector. Sin stock se puede pedir: queda por autorizar.
 */
export const ProductoCatalogoCard = React.memo(function ProductoCatalogoCard({
  producto: p, cantidad, verCantidades, linea, enVivo, onElegirFragancias, onAbrirOferta,
}: ProductoCatalogoCardProps) {
  const c = useColors()
  const stock = stockDeTarjeta(p, verCantidades, enVivo)
  const sinStock = stock.nivel === 'sin'
  const colorPunto = stock.nivel === 'hay' ? c.teal : stock.nivel === 'poco' ? c.warning : c.dangerFill
  const unitario = precioServidor(p)
  const conOferta = p.precioConOferta != null
  const padre = !!p.esPadreDeVariantes
  const enPedido = cantidad > 0
  const abrir = () => (padre ? onElegirFragancias?.(p.id) : onAbrirOferta(p))
  const precio = formatImporte(unitario)
  /** La línea con fragancias puede no tener precio propio: un "$ 0,00" sería mentira. */
  const conPrecio = !padre || unitario > 0
  const Accion = padre ? ChevronRight : Plus
  const estado = padre ? 'Por fragancia' : sinStock ? 'Sin stock' : stock.texto
  const etiqueta = padre ? 'Elegir fragancias' : enPedido ? `Editar ${p.nombre}` : `Añadir ${p.nombre}`

  return (
    <Pressable
      testID={`producto-${p.id}`}
      accessibilityRole="button"
      accessibilityLabel={etiqueta}
      accessibilityValue={{ text: conPrecio ? `${precio}. ${estado}` : estado }}
      onPress={abrir}
      android_ripple={{ color: c.surfaceAlt }}
      style={{
        flex: 1, minHeight: 84, flexDirection: 'row', alignItems: 'center', gap: space[3],
        paddingHorizontal: space[3], paddingVertical: space[1],
        backgroundColor: c.surface, borderBottomWidth: 1, borderBottomColor: c.border,
      }}
    >
      <View style={{ width: 56, height: 56, borderRadius: radii.campo, backgroundColor: c.surfaceAlt, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }}>
        {p.imageUrl ? (
          <Image source={{ uri: urlMiniaturaDeProducto(p.imageUrl) ?? p.imageUrl }} style={{ width: 56, height: 56 }} cachePolicy="memory-disk" contentFit="cover" recyclingKey={p.id} accessibilityIgnoresInvertColors />
        ) : (
          <Package size={24} color={c.textSecondary} />
        )}
      </View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <ProductoIdentidad compacto nombre={p.nombre} marca={p.marca} codigo={p.codigoPropio} lineasNombre={2} />
        {/* La línea con fragancias no tiene stock propio: el stock se ve por fragancia, en el selector. */}
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space[2] }}>
          {padre ? null : <View testID={`stock-punto-${p.id}`} style={{ width: 8, height: 8, borderRadius: radii.pastilla, backgroundColor: colorPunto }} />}
          {/* Un solo texto: sueltos en la fila, Android los mide justos y a veces "Sin stock" se cortaba en "Sin". */}
          <Text testID={`fila-stock-${p.id}`} style={{ ...typeScale.detalleCompacto, color: c.textSecondary, flex: 1 }}>
            <Text style={{ color: sinStock && !padre ? c.danger : c.textSecondary }}>{estado}</Text>
            {enPedido && linea && !padre ? (
              <>{'   '}<Text testID={`linea-resumen-${p.id}`} style={{ ...importe, color: c.text }}>
                {`${mostrarNumero(linea.cantidad)} ${linea.cantidad === 1 ? 'unidad' : 'unidades'}`}
              </Text></>
            ) : verCantidades && !padre ? null : (
              <>{'   '}<Text>{rotuloPresentacion(presentacionDe(p))}</Text></>
            )}
          </Text>
        </View>
      </View>
      {/* Una sola columna a la derecha (precio, unidad y acción apilados): al lado del precio, el "+" le sacaba lugar al nombre.
          El toque es el renglón entero. */}
      <View testID={`fila-derecha-${p.id}`} style={{ flexShrink: 0, alignItems: 'flex-end' }}>
        {conPrecio ? (
          <>
            <Text maxFontSizeMultiplier={maxFontScale} style={{ ...typeScale.filaCompacta, ...importe, color: c.text }}>{precio}</Text>
            {conOferta ? (
              <View style={{ paddingHorizontal: space[2], borderRadius: radii.pastilla, backgroundColor: c.chipFill.porAutorizar.bg }}>
                <Text style={{ ...typeScale.etiqueta, color: c.chipFill.porAutorizar.text }}>Oferta</Text>
              </View>
            ) : (
              <Text style={{ ...typeScale.detalleCompacto, color: c.textSecondary }}>por unidad</Text>
            )}
          </>
        ) : null}
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space[1], marginTop: space[1] }}>
          {enPedido ? (
            <View testID={`fila-cantidad-${p.id}`} style={{ minWidth: 36, height: 36, paddingHorizontal: space[3], borderRadius: radii.pastilla, backgroundColor: c.lime, alignItems: 'center', justifyContent: 'center' }}>
              <Text numberOfLines={1} style={{ ...typeScale.filaCompacta, color: c.ink }}>{cantidadEnPresentacion(p, cantidad)}</Text>
            </View>
          ) : null}
          {enPedido && !padre ? null : (
            <View testID={`${padre ? 'elegir-fragancias' : 'fila-mas'}-${p.id}`} style={{ width: 36, height: 36, borderRadius: radii.pastilla, backgroundColor: c.primaryBg, alignItems: 'center', justifyContent: 'center' }}>
              <Accion size={20} color={c.primaryFg} />
            </View>
          )}
        </View>
      </View>
    </Pressable>
  )
})

export function Redondo({ c, label, a11y, onPress, disabled = false }: { c: ForwardColors; label: string; a11y: string; onPress: () => void; disabled?: boolean }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={a11y}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      android_ripple={{ color: c.surface }}
      style={{ width: 48, height: 48, borderRadius: radii.pastilla, backgroundColor: c.surfaceAlt, alignItems: 'center', justifyContent: 'center' }}
    >
      <Text style={{ ...typeScale.titulo, color: disabled ? c.textSecondary : c.text }}>{label}</Text>
    </Pressable>
  )
}
