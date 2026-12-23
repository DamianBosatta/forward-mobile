import { useAuthStore } from '@/features/auth/store/auth.store'
import ConsolaChoferScreen from './logistica/consola'
import { InicioScreen } from '@/features/inicio/components/InicioScreen'
import { InicioDeposito } from '@/features/inicio/components/InicioDeposito'
import { MiDiaScreen } from '@/features/inicio/components/MiDiaScreen'
import { JornadaAlPie, JornadaEnInicio } from '@/features/jornada'
import { varianteDeInicio } from '@/features/inicio/lib/varianteDeInicio'
import { View } from 'react-native'
import { ConAccesosRapidos } from '@/src/components/layout/AccesosRapidos'
import { AccionPrincipalFab } from '@/src/components/layout/AccionPrincipalFab'
import { esChofer } from '@/src/components/layout/menuModules'

/** Depósito: no lee ventas y maneja stock o compras. Por permisos de hoy (sin capacidades nuevas), nunca por rol (X3). */
const esDepositoPorPermisos = (canDo: (m: 'MOD_VENTAS' | 'MOD_STOCK' | 'MOD_COMPRAS', a: 'read') => boolean) =>
  !canDo('MOD_VENTAS', 'read') && (canDo('MOD_STOCK', 'read') || canDo('MOD_COMPRAS', 'read'))

export default function InicioRoute() {
  const { canDo, hasCapability } = useAuthStore()
  // El chofer lee ventas (para ver el pedido de una parada) pero no las crea. Su inicio es la pantalla de
  // su ruta del día (la consola), sin duplicarla. El resto, un tablero por perfil: CAP_VER_COSTOS → administración,
  // depósito por sus permisos y, si no, Mi día del vendedor.
  const variante = varianteDeInicio({
    esChofer: esChofer(canDo, hasCapability),
    veCostos: hasCapability('CAP_VER_COSTOS'),
    esDeposito: esDepositoPorPermisos(canDo),
  })
  // En teléfono, Inicio lleva la barra de accesos rápidos: Nueva venta al centro si puede vender; la del chofer, "Mi ruta" y "Cobros".
  return (
    <ConAccesosRapidos activa="inicio">
      <JornadaEnInicio>
        {/* En tablet "Nueva venta" es la pastilla flotante (accionPrincipal): sin permiso de vender (chofer, depósito) no se dibuja. */}
        <View style={{ flex: 1 }}>
          {variante === 'chofer' ? <ConsolaChoferScreen /> : variante === 'gestion' ? <InicioScreen /> : variante === 'deposito' ? <InicioDeposito /> : <MiDiaScreen />}
          <AccionPrincipalFab seccion="inicio" />
        </View>
        {/* Mi día lleva la jornada adentro; los otros inicios (quien vende y además maneja o gestiona), al pie. */}
        {variante === 'vendedor' ? null : <JornadaAlPie />}
      </JornadaEnInicio>
    </ConAccesosRapidos>
  )
}
