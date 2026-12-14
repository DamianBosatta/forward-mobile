import { useState } from 'react'
import { Text } from 'react-native'
import { Fingerprint } from 'lucide-react-native'
import { BottomSheet, Button, Field, Notice } from '@/core/ui/fw'
import { safeHaptics } from '@/core/utils/haptics'
import { activarHuella } from '@/features/auth/lib/permisoDeHuella'
import { typeScale, useColors } from '@/libs/theme'

interface Props {
  visible: boolean
  usuario: string
  onCerrar: () => void
  onActivada: () => void
}

/**
 * Prender "Entrar con huella" desde Mi cuenta: el servidor pide la contraseña para dar el permiso. Vive solo en
 * este estado y se vacía al cerrar la hoja o al activarla; nunca pasa por la caché de mutaciones.
 */
export function HojaActivarHuella({ visible, usuario, onCerrar, onActivada }: Props) {
  const c = useColors()
  const [password, setPassword] = useState('')
  const [activando, setActivando] = useState(false)
  const [motivo, setMotivo] = useState<string | null>(null)

  const cerrar = () => {
    // Con el pedido en curso no se cierra: el resultado quedaría sin decirse.
    if (activando) return
    setPassword('')
    setMotivo(null)
    onCerrar()
  }

  const activar = async () => {
    if (activando || !password.trim()) return
    setActivando(true)
    setMotivo(null)
    const r = await activarHuella({ usuario, password })
    setActivando(false)
    safeHaptics.notification(r.activada ? 'success' : 'error')
    if (!r.activada) {
      setMotivo(r.motivo)
      return
    }
    setPassword('')
    onActivada()
  }

  return (
    <BottomSheet visible={visible} onClose={cerrar} accessibilityLabel="Activar la huella">
      <Text accessibilityRole="header" style={[typeScale.seccion, { color: c.text }]}>Activar la huella</Text>
      <Text style={[typeScale.cuerpo, { color: c.text }]}>
        Escribí tu contraseña para confirmar que sos vos. No queda guardada en este teléfono.
      </Text>
      {motivo ? <Notice tone="peligro" testID="huella-aviso-error">{motivo}</Notice> : null}
      <Field
        label="Contraseña"
        value={password}
        onChangeText={(t) => { setPassword(t); setMotivo(null) }}
        secureTextEntry
        verOcultar
        autoCapitalize="none"
        autoComplete="current-password"
        editable={!activando}
        returnKeyType="go"
        onSubmitEditing={() => { void activar() }}
      />
      <Button testID="confirmar-activar-huella" size="lg" label="Activar huella" icon={Fingerprint} loading={activando} disabled={!password.trim()} onPress={() => { void activar() }} />
      <Button label="Cancelar" variant="secundario" size="lg" disabled={activando} onPress={cerrar} />
    </BottomSheet>
  )
}
