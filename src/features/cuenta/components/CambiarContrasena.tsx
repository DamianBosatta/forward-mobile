import React, { useState } from 'react'
import { ScrollView, Text, View } from 'react-native'
import { Check, Plus } from 'lucide-react-native'
import { Button, Field, FORM_MAX_WIDTH, Notice, PieFijo, useColumnaDeFormulario } from '@/core/ui/fw'
import { evaluarClave, type CodigoRequisitoClave } from '@/libs/reglas'
import { radii, space, typeScale, useColors } from '@/libs/theme'
import { mensajeDelServidor } from '@/features/compras/lib/mensaje-error'
import { useCambiarContrasena } from '../api/cuenta'

/**
 * Cambiar la contraseña propia (lámina perfil--clave; la pantalla es `perfil/clave`). Las reglas las valida el servidor.
 * La lista viva de reglas sale de `evaluarClave` (`@forward/reglas`, forward-system #1046, S6): acá solo se rotula.
 */
// Rótulos cortos de la lámina, en su orden; el estado (cumple) lo da `evaluarClave`.
const RULES: { codigo: CodigoRequisitoClave; texto: string }[] = [
  { codigo: 'largo', texto: 'Mínimo 10 caracteres' },
  { codigo: 'mayuscula', texto: 'Una mayúscula' },
  { codigo: 'minuscula', texto: 'Una minúscula' },
  { codigo: 'numero', texto: 'Un número' },
  { codigo: 'simbolo', texto: 'Un símbolo' },
]

function ReglasDeClave({ clave }: { clave: string }) {
  const c = useColors()
  const estado = new Map(evaluarClave(clave).map((r) => [r.codigo, r.cumple]))
  return (
    <View style={{ gap: space[3] }}>
      {RULES.map(({ codigo, texto }) => {
        const cumple = estado.get(codigo) === true
        const Icono = cumple ? Check : Plus
        const etiqueta = `${texto} · ${cumple ? 'cumple' : 'falta'}`
        return (
          <View key={codigo} accessible accessibilityLabel={etiqueta} style={{ flexDirection: 'row', alignItems: 'center', gap: space[3] }}>
            {/* Estado en el ícono (tilde / más) y escrito en el texto; nunca solo el color. */}
            <View testID="regla-marca" style={{ width: 28, height: 28, borderRadius: radii.pastilla, alignItems: 'center', justifyContent: 'center', backgroundColor: cumple ? c.chip.entregado.bg : c.surfaceAlt }}>
              <Icono size={16} color={cumple ? c.chip.entregado.text : c.text} strokeWidth={2.5} />
            </View>
            <Text style={[typeScale.cuerpoDestacado, { color: c.text, flexShrink: 1 }]}>{etiqueta}</Text>
          </View>
        )
      })}
    </View>
  )
}

export function CambiarContrasena({ email }: { email: string | undefined }) {
  const c = useColors()
  const [actual, setActual] = useState('')
  const [nueva, setNueva] = useState('')
  const [repetida, setRepetida] = useState('')
  const m = useCambiarContrasena()
  const noCoinciden = repetida.length > 0 && repetida !== nueva
  const claveValida = evaluarClave(nueva).every((r) => r.cumple)
  const completo = !!email && actual.length > 0 && claveValida && repetida === nueva

  const cambiar = () => {
    if (!completo || !email) return
    m.mutate(
      { email, currentPassword: actual, newPassword: nueva, confirmNewPassword: repetida },
      { onSuccess: () => { setActual(''); setNueva(''); setRepetida('') } },
    )
  }

  const columna = useColumnaDeFormulario()
  const tarjeta = { backgroundColor: c.surface, borderRadius: radii.tarjetaGrande, padding: space[5] }

  // Propuesta Cuenta, frames 4 y 5: avisos arriba, campos en una tarjeta sin borde, reglas en otra y el botón en el pie fijo.
  return (
    <View style={{ flex: 1 }}>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={[{ padding: space[4], gap: space[3], paddingBottom: space[8] }, columna]}>
        {!email ? <Notice tone="info">No tenemos tu correo en este equipo. Cerrá sesión y volvé a entrar para cambiar la contraseña.</Notice> : null}
        {m.isError ? <Notice tone="peligro">{mensajeDelServidor(m.error, 'No se pudo cambiar la contraseña.')}</Notice> : null}
        {m.isSuccess ? <Notice tone="exito">Listo: la contraseña nueva ya vale para entrar.</Notice> : null}
        <View testID="tarjeta-campos" style={[tarjeta, { gap: space[3] }]}>
          <Field label="Contraseña actual" value={actual} onChangeText={(t) => { setActual(t); m.reset() }} secureTextEntry verOcultar autoCapitalize="none" autoComplete="current-password" />
          <Field
            label="Contraseña nueva"
            value={nueva}
            onChangeText={(t) => { setNueva(t); m.reset() }}
            secureTextEntry
            verOcultar
            autoCapitalize="none"
            autoComplete="new-password"
          />
          <Field
            label="Repetir la contraseña nueva"
            error={noCoinciden ? 'Las contraseñas no coinciden.' : undefined}
            value={repetida}
            onChangeText={(t) => { setRepetida(t); m.reset() }}
            secureTextEntry
            verOcultar
            autoCapitalize="none"
            autoComplete="new-password"
          />
        </View>
        <View testID="tarjeta-reglas" style={tarjeta}>
          <ReglasDeClave clave={nueva} />
        </View>
      </ScrollView>
      <PieFijo testID="pie-clave">
        {/* MB-20: el botón tiene el ancho del formulario (la columna menos el relleno de la pantalla). */}
        <View testID="pie-clave-columna" style={columna ? { width: '100%', maxWidth: FORM_MAX_WIDTH - 2 * space[4], alignSelf: 'center', gap: space[2] } : { gap: space[2] }}>
        <Button size="lg" label="Cambiar contraseña" onPress={cambiar} disabled={!completo} loading={m.isPending} />
        {completo ? null : <Text style={[typeScale.secundario, { color: c.textSecondary }]}>Se habilita cuando todo está completo y las dos nuevas coinciden.</Text>}
        </View>
      </PieFijo>
    </View>
  )
}
