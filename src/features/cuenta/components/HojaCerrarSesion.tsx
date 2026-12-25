import React from 'react'
import { Text } from 'react-native'
import { LogOut } from 'lucide-react-native'
import { BottomSheet, Button } from '@/core/ui/fw'
import { typeScale, useColors } from '@/libs/theme'

interface Props {
  visible: boolean
  onCancelar: () => void
  onConfirmar: () => void
}

/** Confirmación de "Cerrar sesión", la misma desde Mi cuenta y desde el menú lateral. */
export function HojaCerrarSesion({ visible, onCancelar, onConfirmar }: Props) {
  const c = useColors()
  return (
    <BottomSheet visible={visible} onClose={onCancelar} accessibilityLabel="Cerrar sesión">
      <Text accessibilityRole="header" style={[typeScale.seccion, { color: c.text }]}>Cerrar sesión</Text>
      <Text style={[typeScale.cuerpo, { color: c.text }]}>Se cierra aquí y en los demás dispositivos; en la web puede seguir abierta unos minutos.</Text>
      <Button testID="confirmar-cerrar-sesion" size="lg" label="Cerrar sesión" variant="peligro" icon={LogOut} onPress={onConfirmar} />
      <Button label="Cancelar" variant="secundario" size="lg" onPress={onCancelar} />
    </BottomSheet>
  )
}
