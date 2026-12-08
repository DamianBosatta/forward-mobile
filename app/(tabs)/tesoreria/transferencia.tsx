import React from 'react'
import { View } from 'react-native'
import { useRouter } from 'expo-router'
import { useColors } from '@/libs/theme'
import { Transferencia } from '@/features/tesoreria/components/Transferencia'

/** Movimiento entre cuentas propias (lámina Transferencia). La barra la dibuja `Transferencia`: su flecha pregunta antes de salir. */
export default function TransferenciaScreen() {
  const c = useColors()
  const router = useRouter()
  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <Transferencia onListo={() => router.back()} onVolver={() => router.back()} />
    </View>
  )
}
