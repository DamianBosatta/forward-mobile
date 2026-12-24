import React from 'react'
import { Text, View } from 'react-native'
import { Clock } from 'lucide-react-native'
import { FONT, radii, space, typeScale, useColors } from '@/libs/theme'
import { PressableFx } from '@/core/ui/fw/PressableFx'
import { formatToLocalTime } from '@/core/utils/fecha'

interface Props {
  /** When the driver arrived (ISO); without it nothing is drawn. */
  llegada: string | null | undefined
  /** Without it the time is only shown (someone else's trip, or a stop already done). */
  onDeshacer?: () => void
}

/** "Llegaste 10:42" with "Deshacer" (S5): the time stored with "¡Llegué!", in the same tone as the `exito` notice. */
export function LlegasteA({ llegada, onDeshacer }: Props) {
  const c = useColors()
  if (!llegada) return null
  const texto = `Llegaste ${formatToLocalTime(llegada, 'HH:mm')}`
  return (
    <View
      testID="llegaste"
      style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', minHeight: 48, columnGap: space[2], paddingLeft: space[4], borderRadius: radii.fila, backgroundColor: c.teal }}
    >
      <View accessible accessibilityRole="text" accessibilityLiveRegion="polite" accessibilityLabel={texto} style={{ flexDirection: 'row', alignItems: 'center', gap: space[2], flexGrow: 1, paddingVertical: space[3] }}>
        <Clock size={20} color={c.ink} strokeWidth={2.5} />
        <Text style={{ ...typeScale.secundario, fontFamily: FONT.bold, fontWeight: '700', color: c.ink }}>{texto}</Text>
      </View>
      {onDeshacer ? (
        <PressableFx
          accessibilityRole="button"
          accessibilityLabel="Deshacer la llegada"
          onPress={onDeshacer}
          android_ripple={{ color: c.surfaceAlt }}
          style={{ minHeight: 48, justifyContent: 'center', paddingHorizontal: space[4], borderRadius: radii.fila }}
        >
          <Text style={{ ...typeScale.secundario, fontFamily: FONT.bold, fontWeight: '700', color: c.ink, textDecorationLine: 'underline' }}>Deshacer</Text>
        </PressableFx>
      ) : null}
    </View>
  )
}
