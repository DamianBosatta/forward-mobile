import React from 'react'
import { Pressable, Text, View } from 'react-native'
import { ChevronDown, ChevronUp } from 'lucide-react-native'
import { radii, space, typeScale, useColors } from '@/libs/theme'

interface Props {
  testID: string
  /** Lo que dice la fila cerrada, p. ej. "4 sin problema". */
  rotulo: string
  abierto: boolean
  onToggle: () => void
  /** Etiqueta para el lector de pantalla; la de "cerrar" la arma el que llama. */
  accessibilityLabel: string
  /** Texto del enlace cuando está cerrado (por defecto "Ver"). */
  verTexto?: string
}

/** Fila punteada con "Ver / Ocultar": el patrón de los productos sin problema de la lámina, reusado en el detalle y en la hoja. */
export function FilaExpandible({ testID, rotulo, abierto, onToggle, accessibilityLabel, verTexto = 'Ver' }: Props) {
  const c = useColors()
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ expanded: abierto }}
      accessibilityLabel={accessibilityLabel}
      android_ripple={{ color: c.surface2 }}
      onPress={onToggle}
      testID={testID}
      style={{ minHeight: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space[2], paddingHorizontal: space[4], borderRadius: radii.tarjetaPlana, borderWidth: 1, borderStyle: 'dashed', borderColor: c.borderStrong }}
    >
      <Text style={[typeScale.secundario, { color: c.textSecondary, flex: 1 }]}>{rotulo}</Text>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space[1] }}>
        <Text style={[typeScale.cuerpoDestacado, { color: c.accentText }]}>{abierto ? 'Ocultar' : verTexto}</Text>
        {abierto ? <ChevronUp size={16} color={c.accentText} /> : <ChevronDown size={16} color={c.accentText} />}
      </View>
    </Pressable>
  )
}
