import React from 'react'
import { Pressable, View, type ViewStyle } from 'react-native'
import { Image } from 'expo-image'
import { Package } from 'lucide-react-native'
import { GROSOR_CONTORNO, marcaDeContorno, radii, space, useColors } from '@/libs/theme'
import { ProductoIdentidad } from './ProductoIdentidad'

export interface FilaProductoCatalogoProps {
  testID: string
  productoId: string
  nombre: string
  marca?: string | null
  codigo?: string | null
  /** URL de la miniatura ya resuelta; sin ella va el ícono de paquete. */
  imagen?: string | null
  accessibilityLabel: string
  accessibilityValueText?: string
  /** Sin `onPress` el renglón es solo lectura (sin rol de botón ni ripple). */
  onPress?: () => void
  /** Fila elegida (panel de ficha en tablet): contorno grueso y estado de accesibilidad. */
  seleccionado?: boolean
  /** Marca de color junto a "Marca · código" (p. ej. "Nuevo", como en la maqueta). */
  insignia?: React.ReactNode
  /** Línea de estado bajo el nombre (stock, punto, presentación). */
  estado: React.ReactNode
  /** Columna derecha (precio o costo, nota y acción), alineada al final. */
  derecha: React.ReactNode
  derechaTestID: string
  /**
   * Borde fino de color alrededor del renglón: verde si hay stock, rojo si no. Solo lo pide el catálogo (que el
   * vendedor le muestra al cliente); Stock y las pantallas de venta o compra no lo llevan. Sin valor, sin borde.
   */
  bordeDeStock?: 'hay' | 'sin' | null
}

/**
 * Renglón compacto del catálogo (maqueta aprobada, búsqueda compacta): foto de 56, marca y código, nombre, una línea
 * de estado y una columna a la derecha; todo el renglón es el toque. Es la forma única de ventas y de compras: cada
 * una pone su estado y su columna derecha (ventas: precio por unidad; compras: costo por bulto).
 */
export const FilaProductoCatalogo = React.memo(function FilaProductoCatalogo({
  testID, productoId, nombre, marca, codigo, imagen, accessibilityLabel, accessibilityValueText, onPress, seleccionado, insignia, estado, derecha, derechaTestID, bordeDeStock,
}: FilaProductoCatalogoProps) {
  const c = useColors()
  // Lo que ya ocupa el borde de stock a cada lado; la línea de abajo mide 1 con o sin él.
  const ladoDeStock = bordeDeStock ? 1.5 : 0
  const estilo: ViewStyle = {
    flex: 1, minHeight: 84, flexDirection: 'row', alignItems: 'center', gap: space[3],
    paddingHorizontal: space[3], paddingVertical: space[1],
    backgroundColor: c.surface, borderBottomWidth: 1, borderBottomColor: c.border,
    // El borde de stock rodea el renglón entero; el color nunca va solo: el texto de stock sigue en la línea de estado.
    ...(bordeDeStock ? { borderWidth: 1.5, borderColor: bordeDeStock === 'hay' ? c.success : c.danger, borderRadius: radii.entradaDeTexto } : null),
    // Elegida: contorno grueso; el relleno descuenta lo que suma el borde para que nada se mueva.
    ...(seleccionado
      ? {
          ...marcaDeContorno(c, true, c.surface),
          borderBottomWidth: GROSOR_CONTORNO,
          borderBottomColor: c.text,
          borderRadius: radii.entradaDeTexto,
          paddingHorizontal: space[3] - (GROSOR_CONTORNO - ladoDeStock),
          paddingTop: space[1] - (GROSOR_CONTORNO - ladoDeStock),
          paddingBottom: space[1] - (GROSOR_CONTORNO - 1),
        }
      : null),
  }
  const Contenedor = onPress ? Pressable : View
  const propsDeToque = onPress
    ? { accessibilityRole: 'button' as const, accessibilityState: { selected: !!seleccionado }, onPress, android_ripple: { color: c.surfaceAlt } }
    : { accessible: true }
  return (
    <Contenedor
      testID={testID}
      accessibilityLabel={accessibilityLabel}
      accessibilityValue={accessibilityValueText ? { text: accessibilityValueText } : undefined}
      {...propsDeToque}
      style={estilo}
    >
      <View style={{ width: 56, height: 56, borderRadius: radii.entradaDeTexto, backgroundColor: c.surfaceAlt, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }}>
        {imagen ? (
          <Image source={{ uri: imagen }} style={{ width: 56, height: 56 }} cachePolicy="memory-disk" contentFit="cover" recyclingKey={productoId} accessibilityIgnoresInvertColors />
        ) : (
          <Package size={24} color={c.textSecondary} />
        )}
      </View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <ProductoIdentidad compacto nombre={nombre} marca={marca} codigo={codigo} lineasNombre={2} insignia={insignia} />
        {estado}
      </View>
      <View testID={derechaTestID} style={{ flexShrink: 0, alignItems: 'flex-end' }}>
        {derecha}
      </View>
    </Contenedor>
  )
})
