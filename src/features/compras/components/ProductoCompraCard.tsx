import React, { memo } from 'react'
import { Text, View } from 'react-native'
import { Layers, Plus } from 'lucide-react-native'
import { BORDE_ELEGIDO, fondoElegido, importe, maxFontScale, radii, space, typeScale, useColors } from '@/libs/theme'
import { formatImporte } from '@/core/ui/fw'
import { FilaProductoCatalogo } from '@/core/ui/fw/FilaProductoCatalogo'
import { getFullImageUrl } from '@/libs/api-client'
import { urlMiniaturaDeProducto } from '@/features/catalogo/lib/miniaturaDeProducto'
import { mostrarNumero } from '@/core/utils/numero'
import type { EmpaqueProducto } from '@/core/utils/empaque'
import { stockDeTarjeta } from '@/features/venta-nueva/lib/carrito'
import { nombreDeEmpaque, sinCosto, type LineaCompra } from '../lib/lineaCompra'
import { stockEnBultos } from '../lib/stockEnBultos'

export interface ProductoComprable extends EmpaqueProducto {
  id: string
  nombre: string
  marca?: string | null
  codigoPropio?: string | null
  imageUrl?: string | null
  /** Stock real actual del depósito (`real` de catalogo-stock; el servidor lo manda en 0 a quien no ve cantidades). */
  real?: number | null
  /** Hay para vender (`puedeVenderse` de catalogo-stock): lo único que ve quien no tiene CAP_VER_CANTIDADES_STOCK. */
  puedeVenderse?: boolean
  /** Stock disponible (actual menos reservado): es lo que parchea el aviso en vivo, igual que en la venta. */
  disponible?: number | null
  stockMinimo?: number | null
  /** Costo por unidad de la ficha (`precioCompraBase` de catalogo-stock; solo llega con CAP_VER_COSTOS). */
  precioCompraBase?: number | null
}

interface Props {
  producto: ProductoComprable
  /** La línea del producto en la compra; sin línea, la tarjeta ofrece "Agregar". */
  linea?: LineaCompra
  onAgregar: (producto: ProductoComprable) => void
  /** Ve cantidades de stock (CAP_VER_CANTIDADES_STOCK); si no, solo "Hay stock / Sin stock". Por defecto sí. */
  verCantidades?: boolean
  /** Hay conexión al stock en vivo: la línea de stock agrega "· ahora". */
  enVivo?: boolean
  /** Abre "Cantidad y costo" con la línea. */
  onAbrir: (linea: LineaCompra) => void
}

/** Lo pedido en la unidad de compra, corto para la pastilla: "3 bultos", "12 u". */
const cantidadCorta = (l: LineaCompra) =>
  l.unidad === 'Unidad' ? `${mostrarNumero(l.cantidad)} u` : `${mostrarNumero(l.cantidad)} ${nombreDeEmpaque(l.unidad, l.cantidad !== 1).toLowerCase()}`

/**
 * Renglón del catálogo de la compra: el mismo de la venta (`FilaProductoCatalogo`: foto, marca y código, nombre, punto y
 * texto de stock con "· ahora" en vivo, acción redonda), con una diferencia: el bulto manda sobre la unidad. El stock se
 * lee en bultos ("12 bultos + 4 u.") con el punto de estado y el ícono de capas y a la derecha va el costo del bulto ("por bulto x 12"). Tocar
 * el renglón agrega el producto o, si ya está en la compra, abre "Cantidad y costo", donde se elige el nivel y se carga el
 * costo. Sin costo cargado se dice "Falta el costo": nunca se inventa uno.
 */
export const ProductoCompraCard = memo(function ProductoCompraCard({ producto: p, linea, onAgregar, onAbrir, enVivo = false, verCantidades = true }: Props) {
  const c = useColors()
  const img = urlMiniaturaDeProducto(getFullImageUrl(p.imageUrl ?? undefined))
  const porBulto = p.bultoContenido != null && p.bultoContenido > 1 ? p.bultoContenido : 1
  const disponible = p.disponible ?? p.real ?? 0
  const nivel = stockDeTarjeta({ disponible, puedeVenderse: p.puedeVenderse ?? disponible > 0, stockMinimo: p.stockMinimo ?? 0, ventaMinimaUnidades: p.ventaMinimaUnidades ?? 1, fraccionMinimaVenta: 'Unidad', bultoContenido: porBulto }, verCantidades).nivel
  const colorPunto = nivel === 'hay' ? c.success : nivel === 'poco' ? c.warning : c.dangerFill
  const sinStock = nivel === 'sin'
  const unidadesStock = p.real ?? p.disponible
  const textoStock = sinStock ? 'Sin stock' : !verCantidades ? 'Hay stock' : typeof unidadesStock === 'number' ? stockEnBultos(unidadesStock, porBulto) : 'Hay stock'
  const conBultos = verCantidades && !sinStock && porBulto > 1
  const falta = linea ? sinCosto(linea) : false
  // El costo de la línea manda; sin línea, el de la ficha (nunca se inventa: sin dato, no se muestra).
  const costoUnitario = linea ? (falta ? null : linea.costoUnitario) : (p.precioCompraBase != null && p.precioCompraBase > 0 ? p.precioCompraBase : null)
  const costoBulto = costoUnitario != null ? costoUnitario * porBulto : null
  const estado = `${textoStock}${enVivo ? ' · ahora' : ''}`
  const abrir = () => { if (linea) onAbrir(linea); else onAgregar(p) }
  const etiqueta = linea ? `Cantidad y costo de ${p.nombre}` : `Agregar ${p.nombre}`

  return (
    <FilaProductoCatalogo
      testID={`producto-${p.id}`}
      productoId={p.id}
      nombre={p.nombre}
      marca={p.marca}
      codigo={p.codigoPropio}
      imagen={img ?? null}
      accessibilityLabel={etiqueta}
      accessibilityValueText={[estado, costoBulto != null ? `${formatImporte(costoBulto)} por bulto` : falta ? 'Falta el costo' : null].filter(Boolean).join('. ')}
      onPress={abrir}
      derechaTestID={`fila-derecha-${p.id}`}
      estado={
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space[1] }}>
          <View testID={`stock-punto-${p.id}`} style={{ width: 8, height: 8, borderRadius: radii.pastilla, backgroundColor: colorPunto }} />
          {conBultos ? <Layers testID={`stock-bultos-${p.id}`} size={14} color={c.textSecondary} /> : null}
          <Text testID={`fila-stock-${p.id}`} style={{ ...typeScale.detalleCompacto, color: c.textSecondary, flex: 1 }}>
            <Text style={{ color: sinStock ? c.danger : c.textSecondary }}>{estado}</Text>
          </Text>
        </View>
      }
      derecha={<>
        {costoBulto != null ? (
          <>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: space[1] }}>
              {porBulto > 1 ? <Layers testID={`costo-bultos-${p.id}`} size={15} color={c.text} /> : null}
              <Text maxFontSizeMultiplier={maxFontScale} style={{ ...typeScale.filaCompacta, ...importe, color: c.text }}>{formatImporte(costoBulto)}</Text>
            </View>
            <Text style={{ ...typeScale.detalleCompacto, color: c.textSecondary }}>{porBulto > 1 ? `por bulto x ${mostrarNumero(porBulto)}` : 'por unidad'}</Text>
          </>
        ) : falta ? (
          <Text style={{ ...typeScale.detalleCompacto, color: c.danger }}>Falta el costo</Text>
        ) : null}
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space[1], marginTop: space[1] }}>
          {linea ? (
            <View testID={`fila-cantidad-${p.id}`} style={{ minWidth: 36, height: 36, paddingHorizontal: space[3] - BORDE_ELEGIDO, borderRadius: radii.pastilla, ...fondoElegido(c, true), alignItems: 'center', justifyContent: 'center' }}>
              <Text numberOfLines={1} style={{ ...typeScale.filaCompacta, color: c.brandInk }}>{cantidadCorta(linea)}</Text>
            </View>
          ) : (
            <View testID={`fila-mas-${p.id}`} style={{ width: 36, height: 36, borderRadius: radii.pastilla, backgroundColor: 'transparent', borderWidth: BORDE_ELEGIDO, borderColor: c.brand, alignItems: 'center', justifyContent: 'center' }}>
              <Plus size={20} color={c.brandInk} />
            </View>
          )}
        </View>
      </>}
    />
  )
})
