import React from 'react'
import { ActivityIndicator, Text, View } from 'react-native'
import { radii, space, typeScale, useColors } from '@/libs/theme'
import type { ConexionStockVivo } from './stockEnVivo'

export const TEXTO_CONEXION: Record<ConexionStockVivo, string> = { conectando: 'Conectando…', enVivo: 'Stock en vivo', sinConexion: 'Sin conexión' }

/**
 * Estado de la conexión del stock en vivo, igual en venta y en compras: punto (o rueda de carga) y texto suelto, sin la
 * forma de pastilla de los chips (es un estado, no un filtro).
 */
export function IndicadorConexionStock({ estado }: { estado: ConexionStockVivo }) {
  const c = useColors()
  const color = estado === 'enVivo' ? c.chip.entregado.text : c.textSecondary
  return (
    <View accessible accessibilityLabel={TEXTO_CONEXION[estado].replace('…', '')} style={{ flexShrink: 1, flexDirection: 'row', alignItems: 'center', gap: space[1] }}>
      {estado === 'conectando' ? (
        <ActivityIndicator testID="conexion-cargando" size="small" color={c.textSecondary} />
      ) : (
        <View style={{ width: 8, height: 8, borderRadius: radii.pastilla, backgroundColor: color }} />
      )}
      <Text style={{ ...typeScale.secundario, flexShrink: 1, color }}>{TEXTO_CONEXION[estado]}</Text>
    </View>
  )
}
