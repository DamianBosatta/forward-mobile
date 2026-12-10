import { useEffect, useRef } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { invalidarPorAvisos, refrescarAlReconectar } from '@/libs/api-client/invalidaciones'
import { gestorStock, type GestorStock } from './stockEnVivo'
import { seEditaAca } from './ventaEnEdicion'

/**
 * Avisos en vivo de cambios de datos: mientras `activo` (hay sesión) se escucha `EntidadCambio` en la
 * conexión de `/hubs/stock` y cada aviso refresca lo afectado por la regla central; el de la venta que se está editando
 * acá solo lo marca viejo, porque es el eco del propio autoguardado (`useVentaEnEdicion`). Al reconectar o
 * volver de segundo plano pudo perderse algún aviso: se vuelven a pedir las consultas montadas que ya vencieron y
 * se marca vieja la caché sin pantalla (MP-03).
 *
 * `refrescarSesion` vuelve a pedir el perfil y los permisos al reconectar: el servidor corta el hub cuando cambian los
 * permisos o el depósito del usuario (F300), y con el depósito nuevo las pantallas se unen a los grupos de ahora.
 */
export function useAvisosEnVivo(
  activo: boolean,
  gestor: Pick<GestorStock, 'suscribirAvisos'> = gestorStock,
  refrescarSesion?: () => void,
): void {
  const queryClient = useQueryClient()
  // Se lee de acá para no reabrir la suscripción si cambia la función.
  const sesion = useRef(refrescarSesion)
  sesion.current = refrescarSesion
  useEffect(() => {
    if (!activo) return
    return gestor.suscribirAvisos({
      alAvisos: (avisos) => { void invalidarPorAvisos(queryClient, avisos, seEditaAca) },
      alReconectar: () => {
        void refrescarAlReconectar(queryClient)
        sesion.current?.()
      },
    })
  }, [activo, gestor, queryClient])
}
