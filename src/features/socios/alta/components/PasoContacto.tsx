import React, { useState } from 'react'
import { Pressable, Text, View } from 'react-native'
import { ChevronDown, ChevronUp } from 'lucide-react-native'
import { maxFontScale, space, typeScale, useColors } from '@/libs/theme'
import { pesoRegular, pesoSemibold } from '@/core/ui/fw'
import { CampoDeSocio } from '@/features/socios/components/CampoDeSocio'
import { HorarioEntregaEditor } from '@/features/clientes/components/HorarioEntregaEditor'
import { CondicionesPagoClienteEditor } from '@/features/clientes/components/CondicionesPagoClienteEditor'
import type { useAltaDeSocio } from '../hooks/useAltaDeSocio'

type Alta = ReturnType<typeof useAltaDeSocio>

export const AYUDA_COMO_PAGA = 'Contado y sin tope, salvo que lo cambies. Solo lo define quien autoriza ventas.'
export const AVISO_PROVEEDOR_UNICO = 'Un proveedor es uno solo por lugar: no lleva varias direcciones, vendedor ni tope de crédito.'

function Opcional({ texto }: { texto: string }) {
  const c = useColors()
  return (
    <Text maxFontSizeMultiplier={maxFontScale} style={{ ...typeScale.secundario, ...pesoSemibold, color: c.text }}>
      {texto} <Text style={{ ...pesoRegular, color: c.textSecondary }}>(opcional)</Text>
    </Text>
  )
}

/** Step 3 of the client ("¿Con quién hablamos?") and step 2 of the supplier ("Contacto y dirección", nothing mandatory). */
export function PasoContacto({ alta }: { alta: Alta }) {
  const c = useColors()
  const [abierto, setAbierto] = useState(false)
  const { datos, cliente, proveedor, esCliente } = alta
  const errores = alta.erroresVisibles('contacto')

  if (!esCliente) {
    return (
      <View style={{ gap: space[4] }}>
        <CampoDeSocio label="Dirección (opcional)" value={datos.direccion} onChangeText={v => alta.cambiarComun('direccion', v)} />
        <CampoDeSocio label="Localidad (opcional)" maxLength={100} value={datos.localidad} onChangeText={v => alta.cambiarComun('localidad', v)} />
        <CampoDeSocio label="Nombre de contacto (opcional)" maxLength={160} value={datos.nombreContacto} onChangeText={v => alta.cambiarComun('nombreContacto', v)} />
        <CampoDeSocio label="Teléfono (opcional)" value={datos.telefono} onChangeText={v => alta.cambiarComun('telefono', v)} keyboardType="phone-pad" />
        <CampoDeSocio label="Email (opcional)" value={datos.email} onChangeText={v => alta.cambiarComun('email', v)} keyboardType="email-address" autoCapitalize="none" error={errores.email} />
        <View style={{ gap: space[1] }}>
          <Opcional texto="Franja de entrega" />
          <Text maxFontSizeMultiplier={maxFontScale} style={{ ...typeScale.secundario, color: c.textSecondary }}>Qué días y a qué hora entrega. Se usa para planear la recepción.</Text>
          <HorarioEntregaEditor filas={proveedor.datos.franja} onChange={v => proveedor.cambiar('franja', v)} mostrarErrores={!!errores.franja} />
        </View>
        <Text maxFontSizeMultiplier={maxFontScale} style={{ ...typeScale.secundario, color: c.textSecondary }}>{AVISO_PROVEEDOR_UNICO}</Text>
      </View>
    )
  }

  return (
    <View style={{ gap: space[4] }}>
      <CampoDeSocio label="Nombre de contacto" help="A quién preguntar al llegar." maxLength={160} value={datos.nombreContacto} onChangeText={v => alta.cambiarComun('nombreContacto', v)} error={errores.nombreContacto} />
      <CampoDeSocio label="Teléfono" value={datos.telefono} onChangeText={v => alta.cambiarComun('telefono', v)} keyboardType="phone-pad" placeholder="221 555-0123" error={errores.telefono} />
      <CampoDeSocio label="Email (opcional)" value={datos.email} onChangeText={v => alta.cambiarComun('email', v)} keyboardType="email-address" autoCapitalize="none" error={errores.email} />
      <View style={{ gap: space[3] }}>
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ expanded: abierto }}
          onPress={() => setAbierto(a => !a)}
          android_ripple={{ color: c.surfaceAlt }}
          style={{ minHeight: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}
        >
          <Opcional texto="Cómo paga" />
          {abierto ? <ChevronUp size={20} color={c.textSecondary} /> : <ChevronDown size={20} color={c.textSecondary} />}
        </Pressable>
        {abierto ? (
          <View style={{ gap: space[3] }}>
            <Text maxFontSizeMultiplier={maxFontScale} style={{ ...typeScale.secundario, color: c.textSecondary }}>{AYUDA_COMO_PAGA}</Text>
            <CondicionesPagoClienteEditor filas={cliente.datos.condiciones} onChange={v => cliente.cambiar('condiciones', v)} soloLectura={!cliente.puedeEditarCondiciones} errores={cliente.erroresCondiciones} />
            {cliente.puedeCambiarPago ? <CampoDeSocio label="Tope de crédito" value={cliente.datos.tope} onChangeText={v => cliente.cambiar('tope', v)} keyboardType="decimal-pad" help="En pesos. Vacío: sin tope." /> : null}
            {cliente.puedeSaldoInicial ? <CampoDeSocio label="Saldo inicial" value={cliente.datos.saldoInicial} onChangeText={v => cliente.cambiar('saldoInicial', v)} keyboardType="decimal-pad" help="Lo que ya debía antes de entrar al sistema, en pesos. Vacío: sin deuda." error={errores.saldoInicial} /> : null}
          </View>
        ) : null}
      </View>
    </View>
  )
}
