import React from 'react'
import { View, Text, Modal, TouchableOpacity, ScrollView, StyleSheet, ActivityIndicator } from 'react-native'
import { space, useColors, typeScale } from '@/libs/theme'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { X, Package, PackageCheck, AlertCircle } from 'lucide-react-native'
import Animated, { FadeIn, FadeOut, SlideInDown, useReducedMotion } from 'react-native-reanimated'
import { useVenta } from '@/libs/api-client'
import { conservaLoGuardado, esFallaDeRed, mensajeDeConsulta } from '@/core/api/errores'
import { useSinConexionSinDatos } from '@/core/network/sinConexion'
import { OtraVentana, formatImporte, pesoSemibold } from '@/core/ui/fw'
import { AvisoGuardado } from '@/core/ui/fw/AvisoGuardado'

interface PedidoDetalleModalProps {
  ventaId: string | null
  clienteNombre?: string
  isVisible: boolean
  onClose: () => void
}

/**
 * Read-only view of a delivery's order contents (items + bultos) for the driver,
 * so they can check what goes in the package without leaving the console.
 */
export const PedidoDetalleModal = ({ ventaId, clienteNombre, isVisible, onClose }: PedidoDetalleModalProps) => {
  const colors = useColors()
  const insets = useSafeAreaInsets()
  const reducido = useReducedMotion()
  const q = useVenta(ventaId ?? '')
  const { data, isLoading, isError, error, dataUpdatedAt } = q
  const sinConexionSinDatos = useSinConexionSinDatos(q)
  const guardado = conservaLoGuardado(error, !!data)

  const items = data?.detalles ?? []
  const totalUnidades = items.reduce((acc, it) => acc + (it.cantidad ?? 0), 0)
  const bultos = data?.bultos?.length ?? 0
  const total = data?.venta?.totalAmount

  return (
    <Modal visible={isVisible} transparent animationType="none" onRequestClose={onClose} statusBarTranslucent navigationBarTranslucent>
      <View style={{ flex: 1, justifyContent: 'flex-end' }}>
        <Animated.View
          entering={reducido ? undefined : FadeIn}
          exiting={reducido ? undefined : FadeOut}
          style={{ ...StyleSheet.absoluteFill, backgroundColor: colors.veil }}
        >
          <TouchableOpacity style={{ flex: 1 }} onPress={onClose} />
        </Animated.View>

        <Animated.View
          entering={reducido ? undefined : SlideInDown.springify().damping(20)}
          style={{
            backgroundColor: colors.surface,
            borderTopLeftRadius: 32,
            borderTopRightRadius: 32,
            padding: 24,
            paddingBottom: space[6] + insets.bottom,
            maxHeight: '85%'
          }}
        >
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 }}>
            <View style={{ flex: 1 }}>
              <Text style={{ ...typeScale.etiqueta, color: colors.primary, letterSpacing: 1.2, marginBottom: 4 }}>CONTENIDO DEL PEDIDO</Text>
              <Text style={{ ...typeScale.titulo, color: colors.text }} numberOfLines={1}>{clienteNombre || 'Pedido'}</Text>
            </View>
            <TouchableOpacity onPress={onClose} style={{ backgroundColor: colors.surface2, padding: 8, borderRadius: 12 }}>
              <X size={20} color={colors.textSecondary} />
            </TouchableOpacity>
          </View>

          {guardado ? <OtraVentana><View style={{ paddingVertical: space[2] }}><AvisoGuardado guardadoA={dataUpdatedAt} /></View></OtraVentana> : null}
          {isLoading ? (
            <View style={{ paddingVertical: 48, alignItems: 'center' }}>
              <ActivityIndicator color={colors.primary} />
            </View>
          ) : (isError && !guardado) || sinConexionSinDatos ? (
            <View style={{ paddingVertical: 48, alignItems: 'center', gap: 10 }}>
              <AlertCircle size={36} color={colors.danger} />
              <Text style={{ ...typeScale.secundario, ...pesoSemibold, color: colors.textMuted, textAlign: 'center' }}>{sinConexionSinDatos || esFallaDeRed(error) ? mensajeDeConsulta(q, 'No se pudo cargar el pedido') : 'No se pudo cargar el pedido'}</Text>
            </View>
          ) : items.length === 0 ? (
            <View style={{ paddingVertical: 48, alignItems: 'center', gap: 10 }}>
              <Package size={36} color={colors.textDisabled} />
              <Text style={{ ...typeScale.secundario, ...pesoSemibold, color: colors.textMuted }}>El pedido no tiene items</Text>
            </View>
          ) : (
            <>
              <ScrollView showsVerticalScrollIndicator={false} style={{ maxHeight: 380 }}>
                {items.map((it, i) => (
                  <View
                    key={it.id ?? i}
                    style={{
                      flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12,
                      borderBottomWidth: i === items.length - 1 ? 0 : 1, borderBottomColor: colors.border
                    }}
                  >
                    <View style={{ minWidth: 44, height: 38, paddingHorizontal: 10, borderRadius: 10, backgroundColor: colors.surfaceAlt, alignItems: 'center', justifyContent: 'center' }}>
                      <Text style={{ ...typeScale.cuerpoDestacado, color: colors.text }}>{it.cantidad}x</Text>
                    </View>
                    <Text style={{ flex: 1, ...typeScale.cuerpoDestacado, color: colors.text }}>{it.productoNombre}</Text>
                  </View>
                ))}
              </ScrollView>

              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 16, paddingTop: 16, borderTopWidth: 1, borderTopColor: colors.border }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <PackageCheck size={18} color={colors.primary} />
                  <Text style={{ ...typeScale.secundario, ...pesoSemibold, color: colors.textSecondary }}>
                    {bultos} {bultos === 1 ? 'pieza' : 'piezas'} · {totalUnidades} u.
                  </Text>
                </View>
                {total != null && (
                  <Text style={{ ...typeScale.cuerpoDestacado, color: colors.text }}>
                    {formatImporte(total, { centavos: false })}
                  </Text>
                )}
              </View>
            </>
          )}
        </Animated.View>
      </View>
    </Modal>
  )
}
