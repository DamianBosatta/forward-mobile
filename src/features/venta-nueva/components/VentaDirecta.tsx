import React from 'react'
import { Pressable, Switch, Text, View } from 'react-native'
import { radii, space, typeScale, useColors } from '@/libs/theme'
import { useNetworkStatus } from '@/core/utils/useNetworkStatus'
import { TEXTO_VENTA_DIRECTA } from '../lib/ventaDirecta'

interface Props { activa: boolean; onChange: (v: boolean) => void }

/**
 * Interruptor "Venta directa (se lleva ahora)" (mockup tanda 2026-12-13 §1; la web: EntregaSection). Sin conexión no se puede
 * prender: la venta directa descuenta stock en el acto y nunca queda en la cola sin señal. Si ya estaba prendida y se
 * corta la señal, se puede apagar; el error claro lo da Confirmar.
 */
export function VentaDirecta({ activa, onChange }: Props) {
  const c = useColors()
  const { isConnected } = useNetworkStatus({ desconocidoCuentaComoSinRed: false })
  const sinConexion = !isConnected
  const deshabilitado = sinConexion && !activa
  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityLabel={TEXTO_VENTA_DIRECTA.titulo}
      accessibilityState={{ checked: activa, disabled: deshabilitado }}
      disabled={deshabilitado}
      onPress={() => onChange(!activa)}
      android_ripple={{ color: c.surfaceAlt }}
      style={{ minHeight: 64, flexDirection: 'row', alignItems: 'center', gap: space[3], paddingHorizontal: space[4], paddingVertical: space[3], borderRadius: radii.fila, backgroundColor: c.surfaceAlt, opacity: deshabilitado ? 0.6 : 1 }}
    >
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={{ ...typeScale.cuerpoDestacado, color: c.text }}>{TEXTO_VENTA_DIRECTA.titulo}</Text>
        <Text style={{ ...typeScale.secundario, color: c.textSecondary }}>{sinConexion && !activa ? TEXTO_VENTA_DIRECTA.sinConexion : TEXTO_VENTA_DIRECTA.ayuda}</Text>
      </View>
      <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" pointerEvents="none">
        <Switch value={activa} disabled={deshabilitado} trackColor={{ false: c.borderStrong, true: c.action }} ios_backgroundColor={c.borderStrong} thumbColor={activa ? c.onAction : c.surface} />
      </View>
    </Pressable>
  )
}
