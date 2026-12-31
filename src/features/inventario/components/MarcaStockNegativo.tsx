import React from 'react'
import { Text, View } from 'react-native'
import { TrendingDown } from 'lucide-react-native'
import { space, typeScale, useColors } from '@/libs/theme'
import { pesoSemibold } from '@/core/ui/fw'
import { mostrarNumero } from '@/core/utils/numero'

/**
 * Red mark for physical stock below zero (web MarcaStockNegativo): icon and text, never color alone. The available
 * number stays floored at 0 (C-017). `cantidad` is omitted where a "Stock real" column already shows it.
 */
export function MarcaStockNegativo({ cantidad }: { cantidad?: number }) {
  const c = useColors()
  return (
    <View testID="marca-stock-negativo" style={{ flexDirection: 'row', alignItems: 'center', gap: space[1], alignSelf: 'flex-start' }}>
      <TrendingDown size={14} color={c.danger} />
      {/* Text and not a chip: a chip is one line and a large font cut the number off. */}
      <Text style={[typeScale.detalleCompacto, pesoSemibold, { color: c.danger, flexShrink: 1 }]}>
        {cantidad == null ? 'Stock negativo' : `Stock negativo: ${mostrarNumero(cantidad)}`}
      </Text>
    </View>
  )
}
