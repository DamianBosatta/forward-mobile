import React from 'react'
import { View } from 'react-native'
import { Button, Notice } from '@/core/ui/fw'
import { space } from '@/libs/theme'

interface Props {
  /** Qué se retomó, con su artículo: "el cobro", "la venta", "la transferencia". */
  que: string
  /** Lo que se sacó o cambió al revisarlo contra lo de hoy (medios, cuentas, caja): se le cuenta a quien lo retoma. */
  cambios?: string[]
  onDescartar: () => void
}

/** «Retomaste <lo que dejaste>» con la salida a un solo toque: quien cargó algo y volvió sabe qué está viendo y puede empezar de cero. */
export function AvisoDeBorrador({ que, cambios = [], onDescartar }: Props) {
  return (
    <View style={{ gap: space[2] }} testID="aviso-de-borrador">
      <Notice tone="info">{`Retomaste ${que} que dejaste.`}</Notice>
      {cambios.length > 0 ? <Notice tone="advertencia">{cambios.join(' ')}</Notice> : null}
      <Button variant="secundario" label="Descartar" accessibilityLabel={`Descartar ${que}`} onPress={onDescartar} />
    </View>
  )
}
