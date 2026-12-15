import React, { memo } from 'react'
import { Image as ExpoImage } from 'expo-image'
import { Pressable, Text, View } from 'react-native'
import { ChevronRight, Package } from 'lucide-react-native'
import { importe, maxFontScale, radii, space, typeScale, useColors } from '@/libs/theme'
import { ProductoIdentidad, formatImporte } from '@/core/ui/fw'
import { getFullImageUrl } from '@/libs/api-client/media'
import { chipDeTarjeta, detalleDeTarjeta, textoVariacion, type ProductoDeTarjeta } from '../lib/presentacion'
import { urlMiniaturaDeProducto } from '../lib/miniaturaDeProducto'

interface Props {
  producto: ProductoDeTarjeta
  /** Lo decide el servidor; undefined = sin dato (líneas o sin depósito): sin punto ni texto de stock. */
  disponible?: boolean
  seleccionado?: boolean
  onPress: () => void
}

/**
 * Renglón del catálogo (maqueta aprobada, catálogo B): el mismo lenguaje que el de Ventas, sin el "+": foto de 56,
 * marca y código, nombre, punto de stock con texto, precio de lista y "por unidad" (o cuánto cambió). La marca
 * "Nuevo" va junto al código. El color nunca va solo: el estado de stock siempre lleva su texto.
 */
export const RenglonDeCatalogo = memo(function RenglonDeCatalogo({ producto, disponible, seleccionado, onPress }: Props) {
  const c = useColors()
  const variacion = textoVariacion(producto.variacionPorcentaje)
  const nuevo = producto.novedad === 'Nuevo'
  const conNovedad = !!producto.novedad && producto.novedad !== 'Ninguna'
  const chip = chipDeTarjeta(producto.novedad, disponible)
  const padre = !!producto.esPadreDeVariantes
  const detalle = detalleDeTarjeta(producto)
  const foto = urlMiniaturaDeProducto(getFullImageUrl(producto.imageUrl))
  const hayStock = disponible === true
  const estado = disponible == null ? null : hayStock ? 'Hay stock' : 'Sin stock'
  const colorPunto = hayStock ? c.teal : c.dangerFill
  const conPrecio = !padre || producto.precioVenta > 0
  const precio = formatImporte(producto.precioVenta)

  return (
    <Pressable
      testID={`renglon-${producto.id}`}
      accessibilityRole="button"
      accessibilityLabel={[`${producto.nombre}, código ${producto.codigoPropio}`, conNovedad ? chip?.label : null, variacion].filter(Boolean).join(', ')}
      accessibilityValue={{ text: [estado, conPrecio ? precio : null].filter(Boolean).join('. ') }}
      accessibilityState={{ selected: !!seleccionado }}
      onPress={onPress}
      android_ripple={{ color: c.surface2 }}
      style={{
        minHeight: 84, flexDirection: 'row', alignItems: 'center', gap: space[3],
        paddingHorizontal: space[3], paddingVertical: space[1],
        backgroundColor: seleccionado ? c.brandSoft : c.surface, borderBottomWidth: 1, borderBottomColor: c.border,
      }}
    >
      <View style={{ width: 56, height: 56, borderRadius: radii.campo, backgroundColor: c.surfaceAlt, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }}>
        {foto ? (
          <ExpoImage source={{ uri: foto }} style={{ width: 56, height: 56 }} contentFit="cover" cachePolicy="memory-disk" recyclingKey={foto} accessibilityIgnoresInvertColors />
        ) : (
          <Package size={24} color={c.textSecondary} />
        )}
      </View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <ProductoIdentidad compacto nombre={producto.nombre} marca={producto.marca} codigo={producto.codigoPropio} lineasNombre={2} />
        <View style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', columnGap: space[2] }}>
          {nuevo ? (
            <View style={{ paddingHorizontal: space[2], borderRadius: radii.pastilla, backgroundColor: c.chipFill.entregado.bg }}>
              <Text maxFontSizeMultiplier={maxFontScale} style={[typeScale.etiqueta, { color: c.chipFill.entregado.text }]}>Nuevo</Text>
            </View>
          ) : null}
          {estado ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: space[2] }}>
              <View testID={`stock-punto-${producto.id}`} style={{ width: 8, height: 8, borderRadius: radii.pastilla, backgroundColor: colorPunto }} />
              <Text style={[typeScale.detalleCompacto, { color: hayStock ? c.textSecondary : c.danger }]}>{estado}</Text>
            </View>
          ) : null}
          {detalle ? <Text style={[typeScale.detalleCompacto, { color: c.textSecondary }]}>{detalle}</Text> : null}
        </View>
      </View>
      <View style={{ flexShrink: 0, alignItems: 'flex-end' }}>
        {conPrecio ? (
          <>
            <Text maxFontSizeMultiplier={maxFontScale} style={[typeScale.filaCompacta, importe, { color: c.text }]}>{precio}</Text>
            {variacion ? (
              <>
                {producto.precioAnterior != null ? (
                  <Text style={[typeScale.detalleCompacto, importe, { color: c.textSecondary, textDecorationLine: 'line-through' }]}>{formatImporte(producto.precioAnterior)}</Text>
                ) : null}
                <Text style={[typeScale.detalleCompacto, { color: c.chip.porAutorizar.text }]}>{variacion}</Text>
              </>
            ) : (
              <Text style={[typeScale.detalleCompacto, { color: c.textSecondary }]}>por unidad</Text>
            )}
          </>
        ) : null}
        <ChevronRight size={20} color={c.textSecondary} />
      </View>
    </Pressable>
  )
})
