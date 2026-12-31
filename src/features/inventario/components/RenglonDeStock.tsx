import React from 'react'
import { Text, View } from 'react-native'
import { importe, maxFontScale, radii, space, typeScale, useColors } from '@/libs/theme'
import { FilaProductoCatalogo } from '@/core/ui/fw/FilaProductoCatalogo'
import { mostrarNumero } from '@/core/utils/numero'
import { getFullImageUrl } from '@/libs/api-client/media'
import { urlMiniaturaDeProducto } from '@/features/catalogo/lib/miniaturaDeProducto'
import type { StockItem } from '@/libs/api-client/types'
import { esStockNegativo, nivelDeStock, sufijoStockNegativo, textoNivelDeStock, textoReservadasDeRenglon, type NivelDeStock } from '../lib/stock-presentacion'
import { MarcaStockNegativo } from './MarcaStockNegativo'

/** Punto de color + texto escrito del estado de stock: el color nunca va solo. */
function EstadoDeStock({ id, nivel, texto }: { id: string; nivel: NivelDeStock; texto: string }) {
  const c = useColors()
  const punto = nivel === 'hay' ? c.success : nivel === 'poco' ? c.warning : c.dangerFill
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: space[2] }}>
      <View testID={`stock-punto-${id}`} style={{ width: 8, height: 8, borderRadius: radii.pastilla, backgroundColor: punto }} />
      <Text testID={`stock-texto-${id}`} style={[typeScale.detalleCompacto, { color: nivel === 'sin' ? c.danger : c.textSecondary, flexShrink: 1 }]}>{texto}</Text>
    </View>
  )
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
  const foto = urlMiniaturaDeProducto(getFullImageUrl(item.imageUrl))
  return (
    <FilaProductoCatalogo
      testID={`renglon-stock-${item.id}`}
      productoId={item.id}
      nombre={item.producto}
      marca={item.marca}
      codigo={item.codigoPropio}
      imagen={foto}
      accessibilityLabel={`${item.producto}, ${item.codigoPropio}, ${texto}, ${numero} unidades, ${reservadas}${sufijoStockNegativo(item)}`}
      onPress={() => onPress(item)}
      derechaTestID={`renglon-stock-derecha-${item.id}`}
      estado={(
        <>
          {conDeposito && item.deposito ? <Text numberOfLines={1} style={[typeScale.detalleCompacto, { color: c.textSecondary }]}>{item.deposito}</Text> : null}
          <EstadoDeStock id={item.id} nivel={nivel} texto={texto} />
          {esStockNegativo(item) ? <MarcaStockNegativo cantidad={item.cantidadActual} /> : null}
        </>
      )}
      derecha={(
        <>
          <Text maxFontSizeMultiplier={maxFontScale} style={[typeScale.titulo, importe, { color: nivel === 'sin' ? c.danger : c.text }]}>{numero}</Text>
          <Text style={[typeScale.detalleCompacto, { color: c.textSecondary }]}>unidades</Text>
          <Text style={[typeScale.detalleCompacto, { color: c.textSecondary }]}>{reservadas}</Text>
        </>
      )}
    />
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
  const nivel: NivelDeStock = hayStock ? 'hay' : 'sin'
  return (
    <FilaProductoCatalogo
      testID={`renglon-sin-cantidades-${codigo}`}
      productoId={codigo}
      nombre={nombre}
      marca={marca}
      codigo={codigo}
      imagen={urlMiniaturaDeProducto(getFullImageUrl(imageUrl))}
      accessibilityLabel={[nombre, codigo, hayStock == null ? null : hayStock ? 'Hay stock' : 'Sin stock'].filter(Boolean).join(', ')}
      derechaTestID={`renglon-sin-cantidades-derecha-${codigo}`}
      estado={hayStock == null ? null : <EstadoDeStock id={codigo} nivel={nivel} texto={hayStock ? 'Hay stock' : 'Sin stock'} />}
      derecha={null}
    />
  )
})
