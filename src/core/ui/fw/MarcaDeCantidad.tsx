import React from 'react'
import { View, type StyleProp, type TextStyle } from 'react-native'
import { radii, space, useColors } from '@/libs/theme'

/**
 * La marca de la derecha en una fila de producto: el "+" en un círculo neutro o, ya cargado, la cantidad rellena en el
 * verde de los botones. No se toca: el control es la fila entera. El color de lo que va adentro lo pone la marca, así
 * el número se lee sobre el relleno.
 */
export function MarcaDeCantidad({ testID, cargada = false, children }: { testID: string; cargada?: boolean; children: React.ReactNode }) {
  const c = useColors()
  const tinta = cargada ? c.primaryFg : c.text
  return (
    <View
      testID={testID}
      style={{
        height: 48,
        ...(cargada
          ? { minWidth: 48, paddingHorizontal: space[3], backgroundColor: c.primaryBg }
          : { width: 48, backgroundColor: c.surfaceAlt }),
        borderRadius: radii.pastilla,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      {React.Children.map(children, (hijo) =>
        // `color` es para el ícono y `style` para el texto.
        React.isValidElement<{ color?: string; style?: StyleProp<TextStyle> }>(hijo)
          ? React.cloneElement(hijo, { color: tinta, style: [hijo.props.style, { color: tinta }] })
          : hijo,
      )}
    </View>
  )
}
