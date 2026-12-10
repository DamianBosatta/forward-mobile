import React, { useState } from 'react'
import { ProductoIdentidad } from '@/core/ui/fw/ProductoIdentidad'
import { Image } from 'expo-image'
import { Pressable, Text, View } from 'react-native'
import { Package, Pencil } from 'lucide-react-native'
import { radii, space, typeScale, importe, useColors, type ForwardColors } from '@/libs/theme'
import { Button, formatImporte } from '@/core/ui/fw'
import type { CatalogoStockItem } from '@/libs/api-client'
import { cantidadEnPresentacion, multiploDe, precioServidor, stockDeTarjeta, subtotalLinea, unidadesPorBultoDe, vendePorBulto, type LineaCarrito } from '../lib/carrito'
import { mostrarNumero } from '../lib/linea'
import { convertirModo, modoDeCantidad, presentacionDe, rotuloPresentacion, unidadesDe, valorEn, type ModoCantidad } from '../lib/presentacion'
import { TOPE_CANTIDAD } from '../lib/teclado'
import { SeVendePor } from './SeVendePor'
import { urlMiniaturaDeProducto } from '@/features/catalogo/lib/miniaturaDeProducto'

interface ProductoCatalogoCardProps {
  producto: CatalogoStockItem
  /** Cantidad en el carrito, en unidades (0 = no está). */
  cantidad: number
  /** Ve cantidades de stock (capacidad CAP_VER_CANTIDADES_STOCK); si no, solo "Hay stock / Sin stock". */
  verCantidades: boolean
  /** La línea del carrito de este producto: la tarjeta dice cuántas unidades lleva, cuánto suma y el descuento. */
  linea?: LineaCarrito
  /** Lo que llevó la última vez (unidades), si la última venta lo tenía. */
  llevoAntes?: number
  /** Hay conexión al stock en vivo: la línea de stock agrega "· ahora". */
  enVivo?: boolean
  onElegirFragancias?: (productoId: string) => void
  /** Cambia la cantidad de la línea (en unidades) desde la tarjeta: selector "Se vende por" y "−" / "+". */
  onCambiarCantidad?: (productoId: string, unidades: number) => void
  /** Abre la pantalla de cantidad y oferta: "Agregar" y, si ya está en el carrito, el chip de edición. */
  onAbrirOferta: (producto: CatalogoStockItem) => void
}

/**
 * Tarjeta del catálogo de venta (propuesta Catálogo): foto, marca, nombre, presentación, oferta, stock en vivo,
 * precio (por bulto y por unidad) y "Agregar" o el chip de edición. Sin stock se puede pedir: queda por autorizar.
 */
export const ProductoCatalogoCard = React.memo(function ProductoCatalogoCard({
  producto: p, cantidad, verCantidades, linea, llevoAntes, enVivo, onElegirFragancias, onCambiarCantidad, onAbrirOferta,
}: ProductoCatalogoCardProps) {
  const c = useColors()
  const stock = stockDeTarjeta(p, verCantidades, enVivo)
  const colorStock = stock.nivel === 'hay' ? c.teal : stock.nivel === 'poco' ? c.warning : c.dangerFill
  const porBulto = vendePorBulto(p)
  const unitario = precioServidor(p)
  const pistas = [llevoAntes ? `Llevó ${llevoAntes} la última vez` : null].filter((t): t is string => !!t)
  const abrir = () => onAbrirOferta(p)
  const pr = presentacionDe(p)
  const enCarrito = !p.esPadreDeVariantes && !!linea && linea.cantidad > 0 && !!onCambiarCantidad
  // Con su producto: la lista reusa la tarjeta y el modo de uno no puede quedar en el siguiente.
  const [elegido, setElegido] = useState<{ id: string; modo: ModoCantidad } | null>(null)
  const modoElegido = elegido?.id === p.id ? elegido.modo : null
  const modo = modoElegido && pr.modos.includes(modoElegido) ? modoElegido : modoDeCantidad(pr, linea?.cantidad ?? 0)
  // Lo que suma el "+" en este modo, en unidades (paso está en las unidades del modo).
  const paso = unidadesDe(pr, modo, pr.paso[modo])
  // Sumar o restar deja fijo el modo en que se venía cargando: si no, al completar un bulto el "+" siguiente sumaría otro bulto.
  const moverCantidad = (cantidadNueva: number) => { setElegido({ id: p.id, modo }); onCambiarCantidad?.(p.id, cantidadNueva) }

  return (
    <View
      testID={`producto-${p.id}`}
      style={{
        flex: 1, flexDirection: 'row', gap: space[3], padding: space[4], borderRadius: radii.tile,
        backgroundColor: c.surface,
      }}
    >
      <View style={{ width: 76, height: 76, borderRadius: radii.fila, backgroundColor: c.surfaceAlt, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }}>
        {p.imageUrl ? (
          <Image source={{ uri: urlMiniaturaDeProducto(p.imageUrl) ?? p.imageUrl }} style={{ width: 76, height: 76 }} cachePolicy="memory-disk" contentFit="cover" recyclingKey={p.id} accessibilityIgnoresInvertColors />
        ) : (
          <Package size={28} color={c.textSecondary} />
        )}
      </View>
      <View style={{ flex: 1, minWidth: 0, gap: space[1] }}>
        <ProductoIdentidad nombre={p.nombre} marca={p.marca} codigo={p.codigoPropio} lineasNombre={3} />
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space[2], flexWrap: 'wrap' }}>
          <Chip c={c} texto={rotuloPresentacion(presentacionDe(p))} />
          {p.precioConOferta != null ? <Chip c={c} texto="Oferta" tono="oferta" /> : null}
        </View>
        {/* La línea con fragancias no tiene stock propio: el stock se ve por fragancia, en el selector. */}
        {p.esPadreDeVariantes ? null : (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: space[2] }}>
            <View testID={`stock-punto-${p.id}`} style={{ width: 8, height: 8, borderRadius: radii.pastilla, backgroundColor: colorStock }} />
            <Text style={{ ...typeScale.secundario, color: c.textSecondary }}>{stock.texto}</Text>
          </View>
        )}
        {linea && linea.cantidad > 0 ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: space[2], flexWrap: 'wrap' }}>
            <Text testID={`linea-resumen-${p.id}`} style={{ ...typeScale.secundario, ...importe, color: c.text }}>
              {`${mostrarNumero(linea.cantidad)} ${linea.cantidad === 1 ? 'unidad' : 'unidades'} · ${formatImporte(subtotalLinea(linea))}`}
            </Text>
            {linea.descuentoPct > 0 ? <Chip c={c} texto={`Descuento ${mostrarNumero(linea.descuentoPct)} %`} tono="oferta" /> : null}
          </View>
        ) : null}
        {enCarrito && linea ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space[2], flexWrap: 'wrap' }}>
            <SeVendePor compacto presentacion={pr} modo={modo}
              onCambiar={(m) => { setElegido({ id: p.id, modo: m }); onCambiarCantidad?.(p.id, convertirModo(pr, m, linea.cantidad)) }} />
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: space[2] }}>
              <Redondo c={c} label="−" a11y={`Restar ${p.nombre}`} disabled={linea.cantidad - paso < multiploDe(p)} onPress={() => moverCantidad(linea.cantidad - paso)} />
              <View style={{ minWidth: 56, height: 48, paddingHorizontal: space[2], borderRadius: radii.cantidad, backgroundColor: c.lime, alignItems: 'center', justifyContent: 'center' }}>
                <Text accessibilityLabel={`${modo === 'bultos' ? 'Bultos' : 'Unidades'}: ${valorEn(pr, modo, linea.cantidad)}`} style={{ ...typeScale.cuerpoDestacado, ...importe, color: c.ink, textAlign: 'center' }}>
                  {mostrarNumero(valorEn(pr, modo, linea.cantidad))}
                </Text>
              </View>
              <Redondo c={c} label="+" a11y={`Sumar ${p.nombre}`} disabled={linea.cantidad + paso > TOPE_CANTIDAD} onPress={() => moverCantidad(linea.cantidad + paso)} />
            </View>
          </View>
        ) : null}
        {pistas.map((t) => <Text key={t} style={{ ...typeScale.secundario, color: c.textSecondary }}>{t}</Text>)}
        <View style={{ gap: space[2], marginTop: space[1] }}>
        {/* Precio y acción en una fila que envuelve: el bloque del precio no se achica (nunca se parte a mitad de número);
            si no entra junto a la acción, la acción baja a su propia línea. */}
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', columnGap: space[2], rowGap: space[2] }}>
          <View style={{ flexGrow: 1, flexShrink: 0 }}>
            {porBulto ? (
              <>
                <Text numberOfLines={1} style={{ ...typeScale.cuerpoDestacado, ...importe, color: c.text }}>{`${formatImporte(unitario)} por unidad`}</Text>
                <Text numberOfLines={1} style={{ ...typeScale.etiqueta, color: c.textSecondary }}>{`${formatImporte(unitario * unidadesPorBultoDe(p))} por bulto`}</Text>
              </>
            ) : (
              <Text numberOfLines={1} style={{ ...typeScale.cuerpoDestacado, ...importe, color: c.text }}>{formatImporte(unitario)}</Text>
            )}
          </View>
          {p.esPadreDeVariantes ? null : cantidad > 0 ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Editar ${p.nombre}`}
              onPress={abrir}
              android_ripple={{ color: c.surfaceAlt }}
              style={{ flexShrink: 0, minHeight: 48, paddingHorizontal: space[4], borderRadius: radii.pastilla, backgroundColor: c.lime, justifyContent: 'center' }}
            >
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: space[1] }}>
                <Text style={{ ...typeScale.cuerpoDestacado, color: c.ink }}>{cantidadEnPresentacion(p, cantidad)}</Text>
                <Pencil size={16} color={c.ink} />
              </View>
            </Pressable>
          ) : (
            <Accion c={c} principal={stock.nivel !== 'sin'} label={stock.nivel === 'sin' ? 'Sin stock' : 'Agregar'} a11y={`Añadir ${p.nombre}`} onPress={abrir} />
          )}
        </View>
        {p.esPadreDeVariantes ? (
          <Button testID={`elegir-fragancias-${p.id}`} label="Elegir fragancias" onPress={() => onElegirFragancias?.(p.id)} />
        ) : null}
        </View>
      </View>
    </View>
  )
})

function Chip({ c, texto, tono }: { c: ForwardColors; texto: string; tono?: 'oferta' }) {
  const colores = tono === 'oferta' ? c.chipFill.porAutorizar : { bg: c.surfaceAlt, text: c.text }
  return (
    <View style={{ paddingHorizontal: space[3], paddingVertical: space[1], borderRadius: radii.pastilla, backgroundColor: colores.bg }}>
      <Text style={{ ...typeScale.etiqueta, color: colores.text }}>{texto}</Text>
    </View>
  )
}

function Accion({ c, label, a11y, onPress, principal = true }: { c: ForwardColors; label: string; a11y?: string; onPress?: () => void; principal?: boolean }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={a11y ?? label}
      onPress={onPress}
      android_ripple={{ color: c.surfaceAlt }}
      style={{ flexShrink: 0, minHeight: 48, paddingHorizontal: space[5], borderRadius: radii.pastilla, backgroundColor: principal ? c.primaryBg : c.surfaceAlt, justifyContent: 'center' }}
    >
      <Text numberOfLines={1} style={{ ...typeScale.cuerpoDestacado, color: principal ? c.primaryFg : c.text }}>{label}</Text>
    </Pressable>
  )
}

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
