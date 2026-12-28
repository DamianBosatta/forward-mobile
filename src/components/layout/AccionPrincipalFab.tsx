import React from 'react'
import { Text, View } from 'react-native'
import { useRouter } from 'expo-router'
import { irASeccion } from '@/core/borradores/irASeccion'
import { usePermissions } from '@/core/auth/RequirePermission'
import { usePuedeTransferir } from '@/features/cuentas/lib/permiso'
import { Fab } from '@/core/ui/fw/Fab'
import { espacioBajoElFab } from '@/core/ui/fw/espacioDelFab'
import { useInsetInferior } from '@/core/ui/fw/insetInferior'
import { useResponsive } from '@/libs/useResponsive'
import { maxFontScale, space, typeScale, useColors } from '@/libs/theme'
import { accionPrincipal, type AccionPrincipal, type SeccionPrincipal } from './accionPrincipal'

/** La acción del "+" de una sección para el usuario de la sesión, o `null` si no puede hacerla. */
export function useAccionPrincipal(seccion: SeccionPrincipal): AccionPrincipal | null {
  const { canDo } = usePermissions()
  const puedeTransferir = usePuedeTransferir()
  return accionPrincipal(seccion, canDo, puedeTransferir)
}

/**
 * Relleno inferior de una lista que comparte pantalla con una pastilla flotante: con la pastilla dibujada deja el espacio
 * para que la última fila (y un estado vacío) salga de abajo de ella; sin pastilla (teléfono, sin permiso) queda el `base` de la pantalla.
 */
export function espacioBajoLaLista(hayPastilla: boolean, insetInferior: number, base: number): number {
  return hayPastilla ? espacioBajoElFab(insetInferior) : base
}

/** Lo mismo para una pastilla que la pantalla monta por su cuenta (`hayPastilla` = la dibuja o no). */
export function useEspacioBajoLaPastilla(hayPastilla: boolean, base: number): number {
  return espacioBajoLaLista(hayPastilla, useInsetInferior(), base)
}

/** Relleno inferior de la lista de una sección con `AccionPrincipalFab`: reserva el lugar solo si la pastilla se dibuja (tablet y con permiso). */
export function useEspacioBajoLaAccion(seccion: SeccionPrincipal, base: number): number {
  const { isTablet } = useResponsive()
  const accion = useAccionPrincipal(seccion)
  return useEspacioBajoLaPastilla(isTablet && accion !== null, base)
}

/**
 * El "+" de la tablet: pastilla teal con la etiqueta de la acción, abajo a la derecha de quien la monte (el panel de
 * la lista, para que no tape el detalle). En teléfono no dibuja nada: ahí la acción va al centro de la barra inferior.
 */
export function AccionPrincipalFab({ seccion }: { seccion: SeccionPrincipal }) {
  const router = useRouter()
  const { isTablet } = useResponsive()
  const accion = useAccionPrincipal(seccion)
  if (!isTablet || !accion) return null
  return <Fab accessibilityLabel={accion.label} label={accion.label} onPress={() => void irASeccion(router, accion.ruta)} />
}

/**
 * Tablet: the section's primary action fixed at the top, beside the list title, so it floats over no row. The result
 * goes in `TopBar`'s `campo`, which keeps `title` as the header for screen readers. `undefined` (phone, or no
 * permission) leaves the normal title.
 */
export function useTituloConAccion(seccion: SeccionPrincipal, titulo: string): React.ReactNode | undefined {
  const router = useRouter()
  const c = useColors()
  const { isTablet } = useResponsive()
  const accion = useAccionPrincipal(seccion)
  if (!isTablet || !accion) return undefined
  return (
    <View testID="titulo-con-accion" style={{ flexDirection: 'row', alignItems: 'center', gap: space[4] }}>
      <Text
        importantForAccessibility="no"
        accessibilityElementsHidden
        numberOfLines={1}
        maxFontSizeMultiplier={maxFontScale}
        style={{ ...typeScale.titulo, color: c.onTopBarStrong, flexShrink: 1 }}
      >
        {titulo}
      </Text>
      <Fab
        accessibilityLabel={accion.label}
        label={accion.label}
        onPress={() => void irASeccion(router, accion.ruta)}
        style={{ position: 'relative', right: 0, bottom: 0 }}
      />
    </View>
  )
}
