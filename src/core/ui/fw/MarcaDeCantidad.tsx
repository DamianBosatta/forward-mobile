import React from 'react'
import { View } from 'react-native'
import { BORDE_ELEGIDO, fondoElegido, radii, space, useColors } from '@/libs/theme'

/**
 * La marca de la derecha en una fila de producto: el "+" en contorno o, ya cargado, la cantidad con la marca de
 * "elegido". No se toca: el control es la fila entera.
 */
export function MarcaDeCantidad({ testID, cargada = false, children }: { testID: string; cargada?: boolean; children: React.ReactNode }) {
  const c = useColors()
  return (
    <View
      testID={testID}
      style={{
        height: 36,
        ...(cargada
          ? { minWidth: 36, paddingHorizontal: space[3] - BORDE_ELEGIDO, ...fondoElegido(c, true) }
          : { width: 36, backgroundColor: 'transparent', borderWidth: BORDE_ELEGIDO, borderColor: c.brand }),
        borderRadius: radii.cantidad,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      {children}
    </View>
  )
}
