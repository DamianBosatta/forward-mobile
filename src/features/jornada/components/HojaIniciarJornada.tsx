import React from 'react'
import { Text, View } from 'react-native'
import { BottomSheet, Button } from '@/core/ui/fw'
import { space, typeScale, useColors } from '@/libs/theme'
import { useIniciarJornada } from '../hooks/useIniciarJornada'
import { useUiJornada } from '../lib/uiJornada'
import { TEXTOS } from '../textos'

/** La hoja que muestra `exigirJornada` sin jornada: al arrancar o confirmar un pedido, al pasar un presupuesto a pedido y al cobrar. Montada una vez en `app/_layout`. */
export function HojaIniciarJornada() {
  const c = useColors()
  const visible = useUiJornada((s) => s.hojaVisible)
  const { iniciar, iniciando } = useIniciarJornada()
  const cerrar = () => useUiJornada.getState().mostrarHoja(false)
  return (
    <BottomSheet visible={visible} onClose={() => { if (!iniciando) cerrar() }} accessibilityLabel={TEXTOS.exigida.titulo}>
      <View style={{ gap: space[1] }}>
        <Text accessibilityRole="header" style={[typeScale.seccion, { color: c.text }]}>{TEXTOS.exigida.titulo}</Text>
        <Text style={[typeScale.cuerpo, { color: c.textSecondary }]}>{TEXTOS.exigida.texto}</Text>
      </View>
      <View style={{ gap: space[2] }}>
        <Button label={TEXTOS.inicio.iniciar} loading={iniciando} onPress={() => void iniciar().then(cerrar)} />
        <Button variant="secundario" label={TEXTOS.exigida.ahoraNo} disabled={iniciando} onPress={cerrar} />
      </View>
    </BottomSheet>
  )
}
