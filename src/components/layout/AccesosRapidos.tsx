import { irASeccion } from '@/core/borradores/irASeccion'
import React from 'react'
import { View } from 'react-native'
import { useRouter } from 'expo-router'
import { Banknote, Boxes, FileText, House, Navigation, User } from 'lucide-react-native'
import { useResponsive } from '@/libs/useResponsive'
import { usePermissions } from '@/core/auth/RequirePermission'
import { safeHaptics } from '@/core/utils/haptics'
import { esChofer, veEntradaDeVentas } from './menuModules'
import { useAccionPrincipal } from './AccionPrincipalFab'
import type { SeccionPrincipal } from './accionPrincipal'
import { BottomBar, NuevaVentaCentral, SobreBarraInferiorProvider, type BottomBarItem } from '@/core/ui/fw'

type Activa = SeccionPrincipal

/**
 * Barra inferior de accesos rápidos (lámina CalleMiDia, D2): Mi día, Ventas, Clientes y Cobros.
 * Solo en teléfono: en tablet el menú está fijo. Cada acceso pide lo mismo que su entrada del menú
 * lateral (Ventas: crear ventas, como la web; Clientes: MOD_CLIENTES; Cobros, que abre
 * las cuentas corrientes: MOD_CC). Al centro va el "+" de la sección (`accionPrincipal`): Nueva venta, Nueva compra, Nuevo cliente, Nuevo proveedor o
 * Nueva transferencia; sin permiso para esa acción no se dibuja.
 */
function AccesosRapidos({ activa }: { activa: Activa }) {
  const router = useRouter()
  const { canDo, hasCapability } = usePermissions()

  const ir = (ruta: string) => () => {
    safeHaptics.impact('light')
    void irASeccion(router, ruta)
  }

  // El chofer (D12, maqueta A): "Mi ruta" y "Cobros"; sin ventas ni clientes. El resto: Mi día, Ventas, Clientes y Cobros.
  const chofer = esChofer(canDo, hasCapability)
  const puedeVender = veEntradaDeVentas(canDo)
  const items: BottomBarItem[] = [
    chofer
      ? { key: 'inicio', label: 'Mi ruta', icon: Navigation, onPress: ir('/(tabs)/') }
      : { key: 'inicio', label: 'Mi día', icon: House, onPress: ir('/(tabs)/') },
    ...(puedeVender ? [{ key: 'ventas', label: 'Ventas', icon: FileText, onPress: ir('/(tabs)/ventas') }] : []),
    ...(!chofer && canDo('MOD_CLIENTES', 'read') ? [{ key: 'clientes', label: 'Clientes', icon: User, onPress: ir('/(tabs)/socios') }] : []),
    ...(!chofer && !puedeVender && canDo('MOD_STOCK', 'read') ? [{ key: 'stock', label: 'Stock', icon: Boxes, onPress: ir('/(tabs)/inventario/stock') }] : []),
    ...(canDo('MOD_CC', 'read') ? [{ key: 'cobros', label: 'Cobros', icon: Banknote, onPress: ir('/(tabs)/cuentas') }] : []),
  ]

  // El "+" del centro cambia con la sección y se esconde sin permiso para su acción (el mismo resolver que usa la tablet).
  const accion = useAccionPrincipal(activa)
  const centro = accion ? <NuevaVentaCentral label={accion.label} icon={accion.icon} onPress={ir(accion.ruta)} /> : undefined

  return <BottomBar items={items} activeKey={activa} center={centro} />
}

/** Envuelve una pantalla principal (Inicio, Ventas, Clientes, Proveedores, Cobros, Compras) y le suma la barra en teléfono. */
export function ConAccesosRapidos({ activa, children }: { activa: Activa; children: React.ReactNode }) {
  const { isTablet } = useResponsive()
  return (
    <View style={{ flex: 1 }}>
      <View style={{ flex: 1 }}>{isTablet ? children : <SobreBarraInferiorProvider>{children}</SobreBarraInferiorProvider>}</View>
      {isTablet ? null : <AccesosRapidos activa={activa} />}
    </View>
  )
}
