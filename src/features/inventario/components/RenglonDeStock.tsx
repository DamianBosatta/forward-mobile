import React from 'react'
import { Image as ExpoImage } from 'expo-image'
import { Pressable, Text, View } from 'react-native'
import { Package } from 'lucide-react-native'
import { importe, maxFontScale, radii, space, typeScale, useColors } from '@/libs/theme'
import { ProductoIdentidad } from '@/core/ui/fw/ProductoIdentidad'
import { mostrarNumero } from '@/core/utils/numero'
import { getFullImageUrl } from '@/libs/api-client/media'
import { urlMiniaturaDeProducto } from '@/features/catalogo/lib/miniaturaDeProducto'
import type { StockItem } from '@/libs/api-client/types'
import { nivelDeStock, textoNivelDeStock, textoReservadasDeRenglon, type NivelDeStock } from '../lib/stock-presentacion'

function Foto({ imageUrl }: { imageUrl?: string | null }) {
  const c = useColors()
  const foto = urlMiniaturaDeProducto(getFullImageUrl(imageUrl))
  return (
    <View accessible={false} importantForAccessibility="no-hide-descendants" style={{ width: 56, height: 56, borderRadius: radii.campo, backgroundColor: c.surfaceAlt, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }}>
      {foto ? <ExpoImage source={{ uri: foto }} style={{ width: 56, height: 56 }} contentFit="cover" cachePolicy="memory-disk" recyclingKey={foto} accessibilityIgnoresInvertColors /> : <Package size={24} color={c.textSecondary} />}
    </View>
  )
}

/** Punto de color + texto escrito del estado de stock: el color nunca va solo. */
function EstadoDeStock({ id, nivel, texto }: { id: string; nivel: NivelDeStock; texto: string }) {
  const c = useColors()
  const punto = nivel === 'hay' ? c.teal : nivel === 'poco' ? c.warning : c.dangerFill
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: space[2] }}>
      <View testID={`stock-punto-${id}`} style={{ width: 8, height: 8, borderRadius: radii.pastilla, backgroundColor: punto }} />
      <Text testID={`stock-texto-${id}`} style={[typeScale.detalleCompacto, { color: nivel === 'sin' ? c.danger : c.textSecondary, flexShrink: 1 }]}>{texto}</Text>
    </View>
  )
}

const FILA = {
  minHeight: 84, flexDirection: 'row' as const, alignItems: 'center' as const, gap: space[3],
  paddingHorizontal: space[3], paddingVertical: space[1], borderBottomWidth: 1,
}

interface Props {
  item: StockItem
  onPress: (item: StockItem) => void
  /** En "Todos los depósitos" cada fila dice de cuál es. */
  conDeposito?: boolean
}

/**
 * Renglón de Stock con cantidades (maqueta aprobada): el de Ventas sin precio ni "+". Foto de 56, marca y código,
 * nombre, punto de estado con su texto ("Hay stock", "Poco stock · mínimo N", "Sin stock · mínimo N") y a la
 * derecha las unidades grandes con las reservadas. Tocarlo abre el detalle.
 */
export const RenglonDeStock = React.memo(function RenglonDeStock({ item, onPress, conDeposito }: Props) {
  const c = useColors()
  const disponible = item.cantidadDisponible ?? 0
  const nivel = nivelDeStock({ cantidadDisponible: disponible, enAlerta: item.enAlerta === true })
  const texto = textoNivelDeStock(nivel, item.stockMinimo ?? 0)
  const reservadas = textoReservadasDeRenglon(item.cantidadReservada ?? 0)
  const numero = mostrarNumero(disponible)
  return (
    <Pressable
      testID={`renglon-stock-${item.id}`}
      accessibilityRole="button"
      accessibilityLabel={`${item.producto}, ${item.codigoPropio}, ${texto}, ${numero} unidades, ${reservadas}`}
      onPress={() => onPress(item)}
      android_ripple={{ color: c.surface2 }}
      style={{ ...FILA, backgroundColor: c.surface, borderBottomColor: c.border }}
    >
      <Foto imageUrl={item.imageUrl} />
      <View style={{ flex: 1, minWidth: 0 }}>
        <ProductoIdentidad compacto nombre={item.producto} marca={item.marca} codigo={item.codigoPropio} lineasNombre={2} />
        {conDeposito && item.deposito ? <Text numberOfLines={1} style={[typeScale.detalleCompacto, { color: c.textSecondary }]}>{item.deposito}</Text> : null}
        <EstadoDeStock id={item.id} nivel={nivel} texto={texto} />
      </View>
      <View accessible={false} style={{ flexShrink: 0, alignItems: 'flex-end' }}>
        <Text maxFontSizeMultiplier={maxFontScale} style={[typeScale.seccionGrande, importe, { color: nivel === 'sin' ? c.danger : c.text }]}>{numero}</Text>
        <Text style={[typeScale.detalleCompacto, { color: c.textSecondary }]}>unidades</Text>
        <Text style={[typeScale.detalleCompacto, { color: c.textSecondary }]}>{reservadas}</Text>
      </View>
    </Pressable>
  )
})

interface PropsSinCantidades {
  nombre: string
  marca?: string | null
  codigo: string
  imageUrl?: string | null
  /** Lo decide el servidor; undefined = sin dato: sin punto ni texto. */
  hayStock?: boolean
}

/**
 * Sin CAP_VER_CANTIDADES_STOCK: el mismo renglón sin ningún número, solo "Hay stock / Sin stock" (decisión del
 * servidor). No se toca: sin cantidades no hay detalle que abrir.
 */
export const RenglonSinCantidades = React.memo(function RenglonSinCantidades({ nombre, marca, codigo, imageUrl, hayStock }: PropsSinCantidades) {
  const c = useColors()
  const nivel: NivelDeStock = hayStock ? 'hay' : 'sin'
  return (
    <View accessible accessibilityLabel={[nombre, codigo, hayStock == null ? null : hayStock ? 'Hay stock' : 'Sin stock'].filter(Boolean).join(', ')} style={{ ...FILA, backgroundColor: c.surface, borderBottomColor: c.border }}>
      <Foto imageUrl={imageUrl} />
      <View style={{ flex: 1, minWidth: 0 }}>
        <ProductoIdentidad compacto nombre={nombre} marca={marca} codigo={codigo} lineasNombre={2} />
        {hayStock == null ? null : <EstadoDeStock id={codigo} nivel={nivel} texto={hayStock ? 'Hay stock' : 'Sin stock'} />}
      </View>
    </View>
  )
})
