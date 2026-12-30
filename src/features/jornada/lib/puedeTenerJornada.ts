import { permisosDesde } from '@/core/auth/lib/permisos'
import type { ModulePermission } from '@/libs/api-client/types'

/**
 * Quién puede pedir su jornada: la misma regla que `GET /Jornadas/actual` en el servidor (ver o crear ventas o cobros).
 * Mientras no se conocen los permisos no se descarta a nadie: se pregunta y decide el servidor.
 */
export function puedeTenerJornada(permissions: readonly ModulePermission[] | null | undefined): boolean {
  if (!permissions) return true
  const { puede } = permisosDesde(permissions)
  return puede('MOD_VENTAS') || puede('MOD_VENTAS', 'create') || puede('MOD_PAGOS') || puede('MOD_PAGOS', 'create')
}
