import React from 'react'
import { View } from 'react-native'
import { TrendingDown } from 'lucide-react-native'
import { space, useColors } from '@/libs/theme'
import { StatusChip } from '@/core/ui/fw'
import { mostrarNumero } from '@/core/utils/numero'

/**
 * Red mark for physical stock below zero (web MarcaStockNegativo): icon and text, never color alone. The available
 * number stays floored at 0 (C-017). `cantidad` is omitted where a "Stock real" column already shows it.
 */
export function MarcaStockNegativo({ cantidad }: { cantidad?: number }) {
  const c = useColors()
  return (
    <View testID="marca-stock-negativo" style={{ flexDirection: 'row', alignItems: 'center', gap: space[1], alignSelf: 'flex-start' }}>
      <TrendingDown size={14} color={c.chip.anulado.text} />
      <StatusChip estado="anulado" label={cantidad == null ? 'Stock negativo' : `Stock negativo: ${mostrarNumero(cantidad)}`} />
    </View>
  )
}
