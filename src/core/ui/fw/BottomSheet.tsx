import React from 'react'
import { Modal, Pressable, StyleSheet, View, useWindowDimensions } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { radii, shadowMd, space, useColors, useIsDark } from '@/libs/theme'
import { useResponsive } from '@/libs/useResponsive'
import { OtraVentana } from './TopBar'
import { useEspacioTeclado } from './useEspacioTeclado'

interface BottomSheetProps {
  visible: boolean
  onClose: () => void
  /** Nombre de la hoja para el lector de pantalla, p. ej. "Elegir cliente". */
  accessibilityLabel: string
  children: React.ReactNode
}

/**
 * Hoja inferior FWD (fondo `bg`, radio 30 arriba, manija de 44 × 5, velo translúcido, token veil).
 * En tablet (≥ 600 px, plan §8) la misma hoja se muestra como diálogo centrado.
 * Es un Modal y no @gorhom/bottom-sheet: el repo monta su proveedor pero ninguna
 * pantalla lo usa, y el Modal resuelve teléfono y tablet con un solo componente.
 */
export function BottomSheet({ visible, onClose, accessibilityLabel, children }: BottomSheetProps) {
  const c = useColors()
  const sombra = shadowMd[useIsDark() ? 'dark' : 'light']
  const { isLarge } = useResponsive()
  const { top, bottom } = useSafeAreaInsets()
  const { height } = useWindowDimensions()
  // Con el teclado abierto la hoja sube lo que el teclado tapa (contenido y pie quedan a la vista) y pierde la barra del sistema.
  const { ref, onLayout, tecladoAbierto, espacio } = useEspacioTeclado()

  // La hoja nunca pasa del alto disponible (pantalla menos barra de estado, teclado y un margen): el ScrollView
  // de adentro se achica y scrollea en vez de meter la hoja bajo la barra de estado en teléfonos bajos.
  const maxHeight = Math.max(0, height - top - espacio - (isLarge ? space[6] * 2 : space[4]))

  const panel = isLarge
    ? { width: '100%' as const, maxWidth: 600, maxHeight, borderRadius: radii.tarjetaGrande, padding: space[6], ...sombra }
    : {
        maxHeight,
        borderTopLeftRadius: radii.tarjetaGrande,
        borderTopRightRadius: radii.tarjetaGrande,
        borderBottomLeftRadius: 0,
        borderBottomRightRadius: 0,
        paddingTop: space[2],
        paddingHorizontal: space[4],
        paddingBottom: space[6] + (tecladoAbierto ? 0 : bottom),
      }

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent navigationBarTranslucent>
      <View ref={ref} onLayout={onLayout} style={[styles.fill, isLarge ? styles.centro : styles.abajo, isLarge && { padding: space[6] }, { paddingBottom: (isLarge ? space[6] : 0) + espacio }]}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Cerrar"
          onPress={onClose}
          style={[StyleSheet.absoluteFill, { backgroundColor: c.veil }]}
        />
        <View
          role="dialog"
          aria-modal
          accessibilityLabel={accessibilityLabel}
          onAccessibilityEscape={onClose}
          style={[{ backgroundColor: c.bg, gap: space[4] }, panel]}
        >
          {!isLarge && (
            <View
              testID="hoja-manija"
              style={{ width: 44, height: 5, borderRadius: radii.pastilla, backgroundColor: c.surfaceAlt, alignSelf: 'center' }}
            />
          )}
          <OtraVentana>{children}</OtraVentana>
        </View>
      </View>
    </Modal>
  )
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  abajo: { justifyContent: 'flex-end' },
  centro: { justifyContent: 'center', alignItems: 'center' },
})
