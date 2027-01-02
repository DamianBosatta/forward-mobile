import React from 'react'
import { Pressable, Text, View } from 'react-native'
import { AlertTriangle } from 'lucide-react-native'
import { radii, space, typeScale, useColors } from '@/libs/theme'
import { conservaLoGuardado, mensajeDeConsulta } from '@/core/api/errores'
import { AvisoGuardado } from '@/core/ui/fw/AvisoGuardado'
import { useVariantesProducto, type VarianteProducto } from '@/libs/api-client/productos'
import type { StockItem } from '@/libs/api-client/types'
import { Esqueletos } from '@/core/ui/estados/Esqueletos'
import { esqueletoDeFilas } from '@/core/ui/estados'
import { TODOS_LOS_DEPOSITOS } from '../hooks/useStockPorDeposito'
import { esStockNegativo, sufijoStockNegativo, textoStockAroma, varianteComoFila } from '../lib/stock-presentacion'
import { MarcaStockNegativo } from './MarcaStockNegativo'
import { enPausaSinDatos } from '@/core/network/sinConexion'

interface Props {
  /** La tarjeta de la línea: su producto es el padre de las fragancias y su depósito, el de cada fragancia. */
  linea: StockItem
  onAbrirDetalle: (item: StockItem) => void
}

/**
 * Panel de fragancias de una línea desplegada (web LineaAromaCards), a todo el ancho debajo de su tarjeta. Usa el
 * endpoint de la web (GET /Productos/{id}/variantes) con el depósito de la tarjeta, así que lo disponible de las
 * activas suma lo de la línea. Una fragancia inactiva va atenuada y lo dice. Tocar una abre el mismo detalle que
 * cualquier artículo. Sin el menú de acciones de cada aroma.
 */
export function FraganciasDeLinea({ linea, onAbrirDetalle }: Props) {
  const c = useColors()
  const depositoId = linea.depositoId && linea.depositoId !== TODOS_LOS_DEPOSITOS ? linea.depositoId : undefined
  const { data, isLoading, isError, error, dataUpdatedAt, fetchStatus } = useVariantesProducto(linea.productoId, true, depositoId)
  const variantes = data ?? []
  const guardado = conservaLoGuardado(error, !!data)

  const aviso = (texto: string, icono?: boolean) => (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: space[2], padding: space[3] }}>
      {icono ? <AlertTriangle size={16} color={c.chip.anulado.text} /> : null}
      <Text style={[typeScale.secundario, { color: icono ? c.chip.anulado.text : c.textSecondary }]}>{texto}</Text>
    </View>
  )

  return (
    <View accessibilityLabel={`Fragancias de ${linea.producto}`} style={{ borderRadius: radii.tarjetaPlana, backgroundColor: c.surface, overflow: 'hidden' }}>
      <Text style={[typeScale.cuerpoDestacado, { color: c.text, paddingHorizontal: space[3], paddingVertical: space[3] }]}>{linea.producto}</Text>
      {guardado ? <View style={{ paddingHorizontal: space[3], paddingBottom: space[3] }}><AvisoGuardado guardadoA={dataUpdatedAt} /></View> : null}
      {isLoading ? (
        <View style={{ padding: space[3] }}>
          <Esqueletos bloques={esqueletoDeFilas(3, 44)} />
        </View>
      ) : enPausaSinDatos({ data, fetchStatus }) ? (
        aviso(mensajeDeConsulta({ error, fetchStatus }, ''), true)
      ) : isError && !guardado ? (
        aviso('No se pudieron cargar los aromas de esta línea.', true)
      ) : variantes.length === 0 ? (
        aviso('Esta línea todavía no tiene aromas generados.')
      ) : (
        variantes.map((v) => {
          const fila = varianteComoFila(v, linea)
          return <Fragancia key={v.id} v={v} fila={fila} onPress={() => onAbrirDetalle(fila)} />
        })
      )}
    </View>
  )
}

function Fragancia({ v, fila, onPress }: { v: VarianteProducto; fila: StockItem; onPress: () => void }) {
  const c = useColors()
  const texto = textoStockAroma(v)
  const inactiva = v.activo === false
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${v.fraganciaNombre ?? v.nombre}, ${texto}${sufijoStockNegativo(fila)}`}
      onPress={onPress}
      android_ripple={{ color: c.border }}
      style={{ minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: space[3], paddingHorizontal: space[3], paddingVertical: space[2], borderTopWidth: 1, borderTopColor: c.border, opacity: inactiva ? 0.6 : 1 }}
    >
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text numberOfLines={2} style={[typeScale.cuerpoDestacado, { color: inactiva ? c.textSecondary : c.text }]}>{v.fraganciaNombre ?? v.nombre}</Text>
        {inactiva ? <Text style={[typeScale.secundario, { color: c.textSecondary }]}>inactivo (no cuenta en la línea)</Text> : null}
        {esStockNegativo(fila) ? <MarcaStockNegativo cantidad={fila.cantidadActual} /> : null}
      </View>
      <Text style={[typeScale.secundario, { color: c.textSecondary }]}>{texto}</Text>
    </Pressable>
  )
}
