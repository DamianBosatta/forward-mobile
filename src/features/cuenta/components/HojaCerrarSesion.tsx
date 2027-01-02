import React, { useEffect, useState } from 'react'
import { Text } from 'react-native'
import { LogOut } from 'lucide-react-native'
import { BottomSheet, Button, Casilla, Notice } from '@/core/ui/fw'
import { typeScale, useColors } from '@/libs/theme'
import { useSinMandar } from '@/features/cuenta/hooks/useSinMandar'

interface Props {
  visible: boolean
  onCancelar: () => void
  onConfirmar: () => void
}

const contar = (n: number, uno: string, varios: string) => `${n} ${n === 1 ? uno : varios}`
type SinMandar = ReturnType<typeof useSinMandar>

const tituloDePendientes = ({ envios, ubicaciones }: SinMandar): string =>
  `${envios > 0 ? contar(envios, 'envío', 'envíos') : contar(ubicaciones, 'ubicación', 'ubicaciones')} sin mandar`

function textoDePendientes({ ventas, reparto, jornada, ubicaciones, paraRevisar }: SinMandar): string {
  const partes = [
    ventas > 0 ? contar(ventas, 'venta', 'ventas') : null,
    reparto > 0 ? `${reparto} del reparto` : null,
    jornada > 0 ? `${jornada} de la jornada` : null,
    ubicaciones > 0 ? contar(ubicaciones, 'ubicación', 'ubicaciones') : null,
  ].filter((p): p is string => p !== null)
  const ultima = partes.pop()
  return [
    `${partes.length > 0 ? `${partes.join(', ')} y ${ultima}` : ultima}.`,
    'No se borran: quedan en este teléfono y se mandan cuando vuelvas a entrar acá con tu usuario.',
    paraRevisar ? 'Lo que está para revisar no sale solo.' : null,
    jornada > 0 || ubicaciones > 0 ? 'La jornada y las ubicaciones se pueden descartar si pasa más de un día o el viaje ya se cerró.' : null,
  ].filter((p) => p !== null).join(' ')
}

/** Confirmación de "Cerrar sesión", la misma desde Mi cuenta y desde el menú lateral. */
export function HojaCerrarSesion({ visible, onCancelar, onConfirmar }: Props) {
  const c = useColors()
  const pendiente = useSinMandar()
  const hayPendiente = pendiente.envios > 0 || pendiente.ubicaciones > 0
  const [entendido, setEntendido] = useState(false)
  // La hoja queda montada: cada vez que se abre hay que confirmar de nuevo.
  useEffect(() => {
    if (!visible) setEntendido(false)
  }, [visible])
  return (
    <BottomSheet visible={visible} onClose={onCancelar} accessibilityLabel="Cerrar sesión">
      <Text accessibilityRole="header" style={[typeScale.seccion, { color: c.text }]}>Cerrar sesión</Text>
      <Text style={[typeScale.cuerpo, { color: c.text }]}>Se cierra aquí y en los demás dispositivos; en la web puede seguir abierta unos minutos.</Text>
      {hayPendiente ? (
        <>
          <Notice testID="sin-mandar" tone="advertencia" title={tituloDePendientes(pendiente)}>{textoDePendientes(pendiente)}</Notice>
          <Casilla label="Entiendo, cerrar igual" marcada={entendido} onPress={() => setEntendido(!entendido)} />
        </>
      ) : null}
      <Button testID="confirmar-cerrar-sesion" size="lg" label="Cerrar sesión" variant="peligro" icon={LogOut} disabled={hayPendiente && !entendido} onPress={onConfirmar} />
      <Button label="Cancelar" variant="secundario" size="lg" onPress={onCancelar} />
    </BottomSheet>
  )
}
