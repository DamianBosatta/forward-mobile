import React from 'react'
import { useRouter } from 'expo-router'
import { irASeccion } from '@/core/borradores/irASeccion'
import type { LucideIcon } from 'lucide-react-native'
import { usePermissions } from '@/core/auth/RequirePermission'
import { usePuedeTransferir } from '@/features/cuentas/lib/permiso'
import { Fab } from '@/core/ui/fw/Fab'
import { espacioBajoElFab } from '@/core/ui/fw/espacioDelFab'
import { useInsetInferior } from '@/core/ui/fw/insetInferior'
import { useResponsive } from '@/libs/useResponsive'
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

/** The same pill as the floating button, but in the flow of the top bar (`TopBar`'s `accion`). */
export function PastillaDeBarra({ label, icon, onPress }: { label: string; icon?: LucideIcon; onPress: () => void }) {
  return <Fab accessibilityLabel={label} label={label} icon={icon} onPress={onPress} style={{ position: 'relative', right: 0, bottom: 0 }} />
}

/**
 * Tablet: the section's primary action, fixed at the top beside the list title so it floats over no row; it goes in
 * `TopBar`'s `accion`. `undefined` on a phone (there it is the centre of the bottom bar) or without permission.
 */
export function useAccionEnBarra(seccion: SeccionPrincipal): React.ReactNode | undefined {
  const router = useRouter()
  const { isTablet } = useResponsive()
  const accion = useAccionPrincipal(seccion)
  if (!isTablet || !accion) return undefined
  return <PastillaDeBarra label={accion.label} icon={accion.icon} onPress={() => void irASeccion(router, accion.ruta)} />
}
