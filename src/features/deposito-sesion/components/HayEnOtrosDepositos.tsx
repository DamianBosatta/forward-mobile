import React from 'react'
import { Text, View } from 'react-native'
import { radii, space, typeScale, useColors } from '@/libs/theme'
import { Button } from '@/core/ui/fw'
import { useCambiarDepositoDeSesion } from '../hooks/useCambiarDepositoDeSesion'
import { useDepositoSesionEfectivo, usePuedeElegirDeposito } from '../hooks/useDepositoDeSesion'

export interface CantidadEnDeposito {
  depositoId: string
  depositoNombre: string
  cantidad: number
}

/**
 * "Hay N en X" con su botón para pasarse a ese depósito (autorizaciones y avisos). No muestra nada con "Todos" ni el
 * depósito ya elegido, que puede venir en lo guardado de antes de cambiar.
 */
export function HayEnOtrosDepositos({ depositos, que }: { depositos: CantidadEnDeposito[]; que?: { uno: string; varios: string } }) {
  const c = useColors()
  const actual = useDepositoSesionEfectivo()
  const puedeElegir = usePuedeElegirDeposito()
  const cambiar = useCambiarDepositoDeSesion()
  const otros = puedeElegir && actual ? depositos.filter((d) => d.depositoId !== actual && d.cantidad > 0) : []
  if (otros.length === 0) return null
  return (
    <View style={{ gap: space[3] }}>
      {otros.map((d) => {
        const sustantivo = que ? ` ${d.cantidad === 1 ? que.uno : que.varios}` : ''
        return (
          <View key={d.depositoId} style={{ padding: space[4], gap: space[3], borderRadius: radii.tarjetaPlana, backgroundColor: c.surface }}>
            <Text style={{ ...typeScale.cuerpoDestacado, color: c.text }}>{`Hay ${d.cantidad}${sustantivo} en ${d.depositoNombre}`}</Text>
            <Button label={`Ir a ${d.depositoNombre}`} variant="secundario" onPress={() => cambiar(d.depositoId)} />
          </View>
        )
      })}
    </View>
  )
}
