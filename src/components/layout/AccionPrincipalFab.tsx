import React from 'react'
import { useRouter } from 'expo-router'
import { irASeccion } from '@/core/borradores/irASeccion'
import { usePermissions } from '@/core/auth/RequirePermission'
import { usePuedeTransferir } from '@/features/cuentas/lib/permiso'
import { Fab } from '@/core/ui/fw/Fab'
import { useResponsive } from '@/libs/useResponsive'
import { accionPrincipal, type AccionPrincipal, type SeccionPrincipal } from './accionPrincipal'

/** La acción del "+" de una sección para el usuario de la sesión, o `null` si no puede hacerla. */
export function useAccionPrincipal(seccion: SeccionPrincipal): AccionPrincipal | null {
  const { canDo } = usePermissions()
  const puedeTransferir = usePuedeTransferir()
  return accionPrincipal(seccion, canDo, puedeTransferir)
}

/**
 * El "+" de la tablet: pastilla lime con la etiqueta de la acción, abajo a la derecha de quien la monte (el panel de
 * la lista, para que no tape el detalle). En teléfono no dibuja nada: ahí la acción va al centro de la barra inferior.
 */
export function AccionPrincipalFab({ seccion }: { seccion: SeccionPrincipal }) {
  const router = useRouter()
  const { isTablet } = useResponsive()
  const accion = useAccionPrincipal(seccion)
  if (!isTablet || !accion) return null
  return <Fab accessibilityLabel={accion.label} label={accion.label} onPress={() => void irASeccion(router, accion.ruta)} />
}
