import React, { useState } from 'react'
import { ScrollView, View, useWindowDimensions } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { space, useColors } from '@/libs/theme'
import { useTeclado } from '@/core/utils/useTecladoVisible'

/** Lo mínimo que se deja de scroll aunque el teclado y el pie ocupen casi todo. */
const ALTO_MINIMO = 128

/**
 * Cuerpo de la hoja: lo que se lee y se completa hace scroll; `pie` (avisos y botones) queda fijo abajo,
 * siempre a la vista. El scroll se encoge con el teclado abierto: la hoja sube sobre el teclado y su
 * borde de arriba no tiene que salirse de la pantalla.
 */
export function Cuerpo({ cabecera, children, pie }: { cabecera: React.ReactNode; children: React.ReactNode; pie?: React.ReactNode }) {
  const c = useColors()
  const { height } = useWindowDimensions()
  const { top, bottom } = useSafeAreaInsets()
  const teclado = useTeclado()
  const [pieAlto, setPieAlto] = useState(0)
  // Manija, relleno y huecos de la hoja que no son ni scroll ni pie (BottomSheet: manija 4, space[2] arriba, space[6] abajo, gap space[4]).
  const reservado = 4 + space[2] + space[6] + space[4] * 2 + (teclado.visible ? 0 : bottom)
  const disponible = (teclado.visible && teclado.arriba > 0 ? teclado.arriba : height) - top - reservado - pieAlto
  const maximo = Math.min(height * 0.8, Math.max(ALTO_MINIMO, disponible))
  return (
    <>
      <ScrollView style={{ maxHeight: maximo, flexGrow: 0 }} contentContainerStyle={{ gap: space[4] }} keyboardShouldPersistTaps="handled">
        {cabecera}
        {children}
      </ScrollView>
      {pie ? (
        <View
          onLayout={(e) => setPieAlto(Math.round(e.nativeEvent.layout.height))}
          style={{ gap: space[2], paddingTop: space[3], borderTopWidth: 1, borderTopColor: c.border }}
        >
          {pie}
        </View>
      ) : null}
    </>
  )
}
