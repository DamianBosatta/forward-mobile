import { ArrowLeftRight, PackagePlus, ShoppingCart, UserPlus, type LucideIcon } from 'lucide-react-native'
import { veEntradaDeVentas, type CanDo } from './menuModules'

/** Secciones con barra inferior en teléfono (y con botón "+" propio en tablet). */
export type SeccionPrincipal = 'inicio' | 'ventas' | 'compras' | 'clientes' | 'proveedores' | 'cobros'

export interface AccionPrincipal {
  /** Texto corto del botón y nombre accesible: lo que abre. */
  label: string
  ruta: string
  /** Ícono del círculo del teléfono y de la pastilla de la tablet. */
  icon: LucideIcon
}

/**
 * Una sola fuente de verdad del "+" de cada sección: lo usan la barra del teléfono (`AccesosRapidos`) y la pastilla
 * de la barra de arriba en la tablet (`useAccionEnBarra`), así no pueden divergir. Sin permiso para la acción de esa sección
 * devuelve `null` (el "+" no se dibuja; no cae a "Nueva venta"). Los permisos son los de siempre: `veEntradaDeVentas`,
 * `canDo(..., 'create')` y `usePuedeTransferir` (que llega ya resuelto en `puedeTransferir`).
 */
export function accionPrincipal(seccion: SeccionPrincipal, canDo: CanDo, puedeTransferir: boolean): AccionPrincipal | null {
  switch (seccion) {
    case 'inicio':
    case 'ventas':
      return veEntradaDeVentas(canDo) ? { label: 'Nueva venta', ruta: '/(tabs)/ventas/nueva', icon: ShoppingCart } : null
    case 'compras':
      return canDo('MOD_COMPRAS', 'create') ? { label: 'Nueva compra', ruta: '/(tabs)/compras/nueva', icon: PackagePlus } : null
    case 'clientes':
      return canDo('MOD_CLIENTES', 'create') ? { label: 'Nuevo cliente', ruta: '/(tabs)/socios/nuevo', icon: UserPlus } : null
    case 'proveedores':
      return canDo('MOD_PROVEEDORES', 'create') ? { label: 'Nuevo proveedor', ruta: '/(tabs)/proveedores/nuevo', icon: UserPlus } : null
    case 'cobros':
      return puedeTransferir ? { label: 'Nueva transferencia', ruta: '/(tabs)/tesoreria/transferencia', icon: ArrowLeftRight } : null
  }
}
