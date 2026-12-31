import React from 'react'
import { Image as ExpoImage } from 'expo-image'
import { Pressable, Text, View } from 'react-native'
import { Package } from 'lucide-react-native'
import { importe, radii, space, typeScale, useColors } from '@/libs/theme'
import { StatusChip } from '@/core/ui/fw'
import { ProductoIdentidad } from '@/core/ui/fw/ProductoIdentidad'
import { mostrarNumero } from '@/core/utils/numero'
import { getFullImageUrl } from '@/libs/api-client/media'
import { urlMiniaturaDeProducto } from '@/features/catalogo/lib/miniaturaDeProducto'
import type { StockItem } from '@/libs/api-client/types'
import { chipDeFilaStock, esStockNegativo, leyendaDeDisponible, sufijoStockNegativo, textoReservadas, textoStockReal } from '../lib/stock-presentacion'
import { MarcaStockNegativo } from './MarcaStockNegativo'

/** Foto del producto o, sin foto, el ícono de paquete (web ProductoCard). */
export function FotoDeProducto({ imageUrl, alto }: { imageUrl?: string | null; alto: number }) {
  const c = useColors()
  const foto = urlMiniaturaDeProducto(getFullImageUrl(imageUrl))
  return (
    <View
      accessible={false}
      importantForAccessibility="no-hide-descendants"
      style={{ height: alto, borderRadius: radii.entradaDeTexto, backgroundColor: c.surfaceAlt, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }}
    >
      {foto ? <ExpoImage source={{ uri: foto }} style={{ width: '100%', height: '100%' }} contentFit="cover" cachePolicy="memory-disk" recyclingKey={foto} /> : <Package size={28} color={c.textSecondary} strokeWidth={1.6} />}
    </View>
  )
}

/**
 * Bloque "disponible" (bloque de cantidad): neutro con stock; fondo suave de atención "En alerta" y de peligro
 * "Sin stock", con el estado siempre escrito.
 */
export function BloqueDisponible({ cantidad, estado, numero = 0 }: { cantidad: string; estado: 'entregado' | 'porAutorizar' | 'anulado' | null; numero?: number }) {
  const c = useColors()
  const tono = estado === 'porAutorizar' ? c.chip.porAutorizar : estado === 'anulado' ? c.chip.anulado : { bg: c.surfaceAlt, text: c.text }
  const palabra = leyendaDeDisponible(estado ?? 'entregado', numero)
  return (
    <View accessible={false} style={{ minWidth: 88, minHeight: 56, alignItems: 'center', justifyContent: 'center', paddingHorizontal: space[4], paddingVertical: space[2], borderRadius: radii.cantidad, backgroundColor: tono.bg }}>
      <Text style={[typeScale.titulo, importe, { color: tono.text }]}>{cantidad}</Text>
      <Text maxFontSizeMultiplier={1.3} style={[typeScale.etiquetaChip, { color: tono.text }]}>{palabra}</Text>
    </View>
  )
}

interface TarjetaProps {
  item: StockItem
  onPress: (item: StockItem) => void
}

// In a grid card the name takes the whole width and the code badge goes below it: sharing the row cut long names.
const NOMBRE_EN_GRILLA = { flexBasis: '100%' } as const

/**
 * Tarjeta de producto de la web (ProductoCard): foto, marca, nombre y código, el disponible para vender grande con
 * "disponible", o en ámbar con "En alerta" (ícono y texto, nunca solo el color). Tocarla abre el detalle. Sin el menú
 * de acciones de la web: mobile solo mira.
 */
export function TarjetaDeProducto({ item, onPress }: TarjetaProps) {
  const c = useColors()
  // One rule for card, row and totals: chipDeFilaStock ("Sin stock" wins over "En alerta" at 0 available).
  const chip = chipDeFilaStock({ cantidadDisponible: item.cantidadDisponible ?? 0, enAlerta: item.enAlerta === true })
  const alerta = chip?.estado === 'porAutorizar'
  const sinStock = chip?.estado === 'anulado'
  const disponible = mostrarNumero(item.cantidadDisponible ?? 0)
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${item.producto}, disponible: ${disponible}${alerta ? ', en alerta de stock' : sinStock ? ', sin stock' : ''}${sufijoStockNegativo(item)}`}
      onPress={() => onPress(item)}
      android_ripple={{ color: c.surfaceAlt }}
      style={{ flex: 1, minWidth: 0, gap: space[2], padding: space[4], borderRadius: radii.tarjetaPlana, overflow: 'hidden', backgroundColor: c.surface }}
    >
      <FotoDeProducto imageUrl={item.imageUrl} alto={72} />
      {/* flex 1: the identity absorbs the free height so every card's quantity block sits at the same bottom line */}
      <View style={{ flex: 1 }}>
        <ProductoIdentidad nombre={item.producto} marca={item.marca} codigo={item.codigoPropio} estiloNombre={NOMBRE_EN_GRILLA} />
      </View>
      <View style={{ alignSelf: 'flex-start' }}>
        <BloqueDisponible numero={item.cantidadDisponible ?? 0} cantidad={disponible} estado={chip?.estado === 'porAutorizar' || chip?.estado === 'anulado' ? chip.estado : 'entregado'} />
      </View>
      {esStockNegativo(item) ? <MarcaStockNegativo cantidad={item.cantidadActual} /> : null}
    </Pressable>
  )
}

interface TarjetaLineaProps extends TarjetaProps {
  abierta: boolean
  onAlternar: () => void
}

/**
 * Línea con fragancias (web LineaCard): una sola tarjeta con el total de la línea "en stock (línea)" (lo suma el
 * servidor) y "Ver fragancias", que despliega el panel de la línea debajo. Tocar la tarjeta abre su detalle.
 */
export function TarjetaDeLinea({ item, onPress, abierta, onAlternar }: TarjetaLineaProps) {
  const c = useColors()
  const disponible = mostrarNumero(item.cantidadDisponible ?? 0)
  return (
    <View style={{ flex: 1, minWidth: 0, borderRadius: radii.tarjetaPlana, backgroundColor: c.surface, padding: space[3], gap: space[2] }}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${item.producto}, total en stock: ${disponible}${sufijoStockNegativo(item)}`}
        onPress={() => onPress(item)}
        android_ripple={{ color: c.surfaceAlt }}
        style={{ gap: space[2] }}
      >
        <FotoDeProducto imageUrl={item.imageUrl} alto={72} />
        <ProductoIdentidad nombre={item.producto} marca={item.marca} codigo={item.codigoPropio} estiloNombre={NOMBRE_EN_GRILLA} />
        <View style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', columnGap: space[1] }}>
          <Text style={[typeScale.titulo, importe, { color: c.text }]}>{disponible}</Text>
          <Text style={[typeScale.secundario, { color: c.textSecondary }]}>en stock (línea)</Text>
        </View>
        {esStockNegativo(item) ? <MarcaStockNegativo cantidad={item.cantidadActual} /> : null}
      </Pressable>
      <BotonFragancias abierta={abierta} onPress={onAlternar} />
    </View>
  )
}

/** "Ver fragancias" / "Ocultar fragancias", con el estado plegado o desplegado para el lector de pantalla. */
export function BotonFragancias({ abierta, onPress }: { abierta: boolean; onPress: () => void }) {
  const c = useColors()
  const label = abierta ? 'Ocultar fragancias' : 'Ver fragancias'
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ expanded: abierta }}
      onPress={onPress}
      android_ripple={{ color: c.surfaceAlt }}
      style={{ minHeight: 44, justifyContent: 'center' }}
    >
      <Text style={[typeScale.cuerpoDestacado, { color: c.brandInk }]}>{label}</Text>
    </Pressable>
  )
}

interface FilaListaProps extends TarjetaProps {
  conDeposito: boolean
  linea?: { abierta: boolean; onAlternar: () => void }
}

const COLUMNAS = ['Disponible', 'Stock real', 'Reservado', 'Por entrar', 'Mínimo'] as const

function CeldaNumero({ children, fuerte }: { children: string; fuerte?: boolean }) {
  const c = useColors()
  return <Text style={[fuerte ? typeScale.cuerpoDestacado : typeScale.cuerpo, importe, { width: 92, textAlign: 'right', color: c.text }]}>{children}</Text>
}

/** Renglón de la Lista en tablet: Producto · Disponible · Stock real · Reservado · Por entrar · Mínimo (columnas de la web). */
export function FilaDeTabla({ item, onPress, conDeposito, linea }: FilaListaProps) {
  const c = useColors()
  const chip = chipDeFilaStock(item)
  return (
    <View style={{ backgroundColor: c.surface, borderRadius: radii.tarjetaPlana, paddingHorizontal: space[3] }}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${item.producto}, ${item.codigoPropio}${sufijoStockNegativo(item)}`}
        onPress={() => onPress(item)}
        android_ripple={{ color: c.surfaceAlt }}
        style={{ flexDirection: 'row', alignItems: 'center', gap: space[2], minHeight: 56, paddingVertical: space[2] }}
      >
        <View style={{ flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: space[2] }}>
          <View style={{ flexShrink: 1 }}>
            <ProductoIdentidad nombre={item.producto} marca={item.marca} codigo={item.codigoPropio} lineasNombre={1} />
            {conDeposito && item.deposito ? <Text numberOfLines={1} style={[typeScale.secundario, { color: c.textSecondary }]}>{item.deposito}</Text> : null}
            {esStockNegativo(item) ? <MarcaStockNegativo /> : null}
          </View>
          {/* StatusChip aligns itself to the start; this wrapper centers it in the row. */}
          {chip ? <View testID={`fila-estado-${item.id}`} style={{ alignSelf: 'center' }}><StatusChip estado={chip.estado} label={chip.label} /></View> : null}
        </View>
        <CeldaNumero fuerte>{mostrarNumero(item.cantidadDisponible)}</CeldaNumero>
        <CeldaNumero>{mostrarNumero(item.cantidadActual)}</CeldaNumero>
        <CeldaNumero>{mostrarNumero(item.cantidadReservada)}</CeldaNumero>
        <CeldaNumero>{mostrarNumero(item.cantidadVirtual)}</CeldaNumero>
        <CeldaNumero>{mostrarNumero(item.stockMinimo)}</CeldaNumero>
      </Pressable>
      {linea ? <BotonFragancias abierta={linea.abierta} onPress={linea.onAlternar} /> : null}
    </View>
  )
}

export function CabeceraDeTabla() {
  const c = useColors()
  return (
    <View style={{ flexDirection: 'row', gap: space[2], paddingHorizontal: space[3], paddingBottom: space[1] }}>
      <Text style={[typeScale.secundario, { flex: 1, color: c.textSecondary }]}>Producto</Text>
      {COLUMNAS.map((label) => (
        <Text key={label} style={[typeScale.secundario, { width: 92, textAlign: 'right', color: c.textSecondary }]}>{label}</Text>
      ))}
    </View>
  )
}
