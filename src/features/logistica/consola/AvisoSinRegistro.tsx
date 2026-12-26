import React from 'react'
import { Linking, View } from 'react-native'
import { Button, Notice } from '@/core/ui/fw'
import { space } from '@/libs/theme'
import type { PermisoDenegado } from '../gps/useRegistroGps'

const SIN_PERMISO: Record<PermisoDenegado, string> = {
  denegado: 'La app no tiene permiso para usar tu ubicación. Activalo en la configuración.',
  denegadoEnEsteViaje: 'No diste permiso de ubicación: este viaje sigue sin registrarse. Si lo activás en la configuración, se registra desde el próximo.',
}

/** El viaje sigue, pero el teléfono no deja registrar el recorrido: la oficina no ve el camión. */
export function AvisoSinRegistro({ permiso = null, alReintentar }: { permiso?: PermisoDenegado | null; alReintentar: () => void }) {
  return (
    <View style={{ gap: space[2] }}>
      <Notice tone="advertencia" title="No se está registrando el recorrido.">{permiso ? SIN_PERMISO[permiso] : 'Prendé la ubicación del teléfono.'}</Notice>
      {permiso
        ? <Button variant="secundario" label="Abrir la configuración" onPress={() => { void Linking.openSettings() }} />
        : <Button variant="secundario" label="Reintentar" onPress={alReintentar} />}
    </View>
  )
}
