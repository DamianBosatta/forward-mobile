import React from 'react'
import {
  Modal, View, Text, Pressable, ScrollView, StyleSheet,
} from 'react-native'
import { AlertTriangle, CheckCircle2, Info } from 'lucide-react-native'
import { useResponsive } from '@/libs/useResponsive'
import { useColors, maxFontScale, radii, space, typeScale } from '@/libs/theme'
import { Button } from './fw/Button'

// ─── tipos ────────────────────────────────────────────────────────────────────

export type ConfirmVariant = 'danger' | 'success' | 'info' | 'warning' | 'primary'

interface ConfirmModalProps {
  visible: boolean
  title: string
  message?: string
  variant?: ConfirmVariant
  confirmLabel?: string
  cancelLabel?: string
  onConfirm: () => void
  onCancel: () => void
  children?: React.ReactNode
  footer?: React.ReactNode
  hideButtons?: boolean
  loading?: boolean
  /** Tocar el velo cancela. Apagado por defecto: la ventana se cierra solo con sus botones o con el atrás. */
  cerrarAlTocarElVelo?: boolean
}

// ─── config por variante ──────────────────────────────────────────────────────

/** Ícono y acento de cada variante, con colores del tema. El color de los botones es del `Button` compartido. */
function useVariant(variant: ConfirmVariant, colors: ReturnType<typeof useColors>) {
  switch (variant) {
    case 'success':
      return { Icon: CheckCircle2, color: colors.success }
    case 'warning':
      return { Icon: AlertTriangle, color: colors.warning }
    case 'info':
      return { Icon: Info, color: colors.info }
    case 'primary':
      return { Icon: Info, color: colors.primary }
    case 'danger':
    default:
      return { Icon: AlertTriangle, color: colors.danger }
  }
}

// ─── componente ───────────────────────────────────────────────────────────────

export function ConfirmModal({
  visible,
  title,
  message,
  variant = 'danger',
  confirmLabel = 'Confirmar',
  cancelLabel,
  onConfirm,
  onCancel,
  children,
  footer,
  hideButtons = false,
  loading = false,
  cerrarAlTocarElVelo = false,
}: ConfirmModalProps) {
  const colors = useColors()
  const { isTablet } = useResponsive()
  const { Icon, color: accentColor } = useVariant(variant, colors)

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onCancel}
      statusBarTranslucent
      navigationBarTranslucent
    >
      <View
        style={{
          flex: 1,
          backgroundColor: colors.veil,
          alignItems: 'center',
          justifyContent: 'center',
          paddingHorizontal: space[6],
        }}
      >
          {cerrarAlTocarElVelo && (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Cerrar"
              onPress={loading ? undefined : onCancel}
              style={StyleSheet.absoluteFill}
            />
          )}

          {/* Card */}
          <View
            style={{
              width: '100%',
              // En tablet la tarjeta no se estira a todo el ancho (MB-16); en teléfono mide lo de siempre.
              ...(isTablet ? { maxWidth: 480, alignSelf: 'center' as const } : null),
              maxHeight: '90%',
              backgroundColor: colors.surface,
              borderRadius: radii.ventana,
              padding: space[6],
            }}
          >
            {/* Lo que se lee se desplaza si no entra; los botones quedan siempre a la vista. */}
            <ScrollView bounces={false} keyboardShouldPersistTaps="handled" style={{ flexGrow: 0, flexShrink: 1 }}>
              {/* Ícono */}
              <View style={{ alignItems: 'center', marginBottom: 20 }}>
                <View style={{
                  width: 64, height: 64, borderRadius: radii.tarjetaPlana,
                  backgroundColor: accentColor + '15',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}>
                  <Icon size={28} color={accentColor} strokeWidth={2.5} />
                </View>
              </View>

              {/* Textos */}
              <Text
                accessibilityRole={message ? undefined : 'alert'}
                maxFontSizeMultiplier={maxFontScale}
                style={{
                  ...typeScale.seccion,
                  color: colors.text,
                  textAlign: 'center',
                  marginBottom: space[2],
                }}
              >
                {title}
              </Text>

              {message && (
                <Text
                  accessibilityRole="alert"
                  maxFontSizeMultiplier={maxFontScale}
                  style={{
                    ...typeScale.secundario,
                    color: colors.textMuted,
                    textAlign: 'center',
                    marginBottom: space[6],
                  }}
                >
                  {message}
                </Text>
              )}

              {/* Custom Content */}
              {children && (
                <View style={{ marginBottom: 24 }}>
                  {children}
                </View>
              )}
            </ScrollView>

            {/* Botones: apilados, confirmar arriba. `column-reverse` deja el orden del árbol como estaba. */}
            {footer ? footer : !hideButtons && (
              <View style={{ flexDirection: 'column-reverse', width: '100%', gap: space[2] }}>
                <Button label={cancelLabel || 'Cancelar'} variant="secundario" disabled={loading} onPress={onCancel} />
                <Button label={confirmLabel} variant={variant === 'danger' ? 'peligroFuerte' : 'primario'} loading={loading} onPress={onConfirm} />
              </View>
            )}
          </View>
        </View>
    </Modal>
  )
}
