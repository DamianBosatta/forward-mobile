import React, { memo } from 'react'
import { Image as ExpoImage } from 'expo-image'
import { Pressable, Text, View } from 'react-native'
import { Package } from 'lucide-react-native'
import { GROSOR_CONTORNO, importe, marcaDeContorno, radii, space, typeScale, useColors } from '@/libs/theme'
import { ProductoIdentidad, StatusChip, formatImporte } from '@/core/ui/fw'
import { getFullImageUrl } from '@/libs/api-client/media'
import { chipDeTarjeta, detalleDeTarjeta, textoVariacion, type ProductoDeTarjeta } from '../lib/presentacion'
import { urlMiniaturaDeProducto } from '../lib/miniaturaDeProducto'

interface ProductoCardProps {
  producto: ProductoDeTarjeta
  /** Lo decide el servidor; undefined = sin dato (líneas o sin depósito): sin chip. */
  disponible?: boolean
  grilla?: boolean
  seleccionado?: boolean
  onPress: () => void
}

/**
 * Tarjeta del catálogo de consulta (lámina CatalogoConsulta): foto, código, chip, nombre y precio de lista. El chip lleva
 * el color de la novedad (verde nuevo, ámbar precio nuevo, rojo sin stock) y un precio que cambió muestra la variación.
 */
export const ProductoCard = memo(function ProductoCard({ producto, disponible, grilla, seleccionado, onPress }: ProductoCardProps) {
  const c = useColors()
  const chip = chipDeTarjeta(producto.novedad, disponible)
  const variacion = textoVariacion(producto.variacionPorcentaje)
  const sinStock = producto.novedad === 'SinStock'
  const conNovedad = !!producto.novedad && producto.novedad !== 'Ninguna'
  const detalle = detalleDeTarjeta(producto)
  const foto = urlMiniaturaDeProducto(getFullImageUrl(producto.imageUrl))
  const ladoFoto = grilla ? undefined : 84

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={[`${producto.nombre}, código ${producto.codigoPropio}`, conNovedad ? chip?.label : null, variacion].filter(Boolean).join(', ')}
      accessibilityState={{ selected: !!seleccionado }}
      // Estilo fijo y no una función de `pressed` (regla de pressableEstiloFijo.test.ts). El toque se marca con el
      // ripple nativo.
      android_ripple={{ color: c.surface2 }}
      style={{
        flex: grilla ? 1 : undefined,
        flexDirection: grilla ? 'column' : 'row',
        gap: space[3],
        padding: space[3] - GROSOR_CONTORNO,
        borderRadius: radii.tarjetaPlana,
        // Clips the Android ripple to the rounded corners.
        overflow: 'hidden',
        // Sin sombra: la elegida lleva contorno grueso, además de accessibilityState.selected.
        ...marcaDeContorno(c, !!seleccionado, c.surface),
      }}
    >
      <View
        style={{
          width: ladoFoto,
          height: grilla ? 120 : 84,
          borderRadius: radii.entradaDeTexto,
          backgroundColor: c.surfaceAlt,
          alignItems: 'center',
          justifyContent: 'center',
          overflow: 'hidden',
        }}
      >
        {foto ? (
          <ExpoImage source={{ uri: foto }} style={{ width: '100%', height: '100%' }} contentFit="cover" cachePolicy="memory-disk" recyclingKey={foto} />
        ) : (
          <Package size={32} color={c.textSecondary} strokeWidth={1.6} />
        )}
      </View>
      <View style={{ flex: 1, minWidth: 0, gap: space[1] }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: space[2] }}>
          <ProductoIdentidad nombre={producto.nombre} marca={producto.marca} codigo={producto.codigoPropio} />
          {chip ? <StatusChip estado={chip.estado} label={chip.label} /> : null}
        </View>
        {detalle ? <Text style={[typeScale.secundario, { color: c.textSecondary }]}>{detalle}</Text> : null}
        {/* wrap + marginLeft auto: en la grilla el importe baja de renglón y queda a la derecha. */}
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', columnGap: space[2] }}>
          <Text style={[typeScale.secundario, { color: c.textSecondary }]}>Precio de lista</Text>
          <Text style={[typeScale.seccion, importe, { marginLeft: 'auto', color: sinStock ? c.textSecondary : c.text }]}>{formatImporte(producto.precioVenta)}</Text>
        </View>
        {variacion ? (
          <View style={{ flexDirection: 'row', justifyContent: 'flex-end', alignItems: 'baseline', gap: space[2] }}>
            {producto.precioAnterior != null ? (
              <Text style={[typeScale.secundario, importe, { color: c.textSecondary, textDecorationLine: 'line-through' }]}>
                {formatImporte(producto.precioAnterior)}
              </Text>
            ) : null}
            <Text style={[typeScale.etiqueta, { color: c.chip.porAutorizar.text }]}>{variacion}</Text>
          </View>
        ) : null}
      </View>
    </Pressable>
  )
})
