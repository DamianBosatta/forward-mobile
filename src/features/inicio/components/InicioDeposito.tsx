import { irASeccion } from '@/core/borradores/irASeccion'
import { plural } from '@/core/ui/plural'
import React, { useCallback, useState } from 'react'
import { RefreshControl, ScrollView, View } from 'react-native'
import { useRouter } from 'expo-router'
import { Search } from 'lucide-react-native'
import { space, useColors } from '@/libs/theme'
import { useAuthStore } from '@/core/auth/store/auth.store'
import { useShallow } from 'zustand/react/shallow'
import { conservaLoGuardado } from '@/core/api/errores'
import { TopBar, useColumnaDeFormulario, useInsetInferior, useMenuLeading } from '@/core/ui/fw'
import { useAccionEnBarra } from '@/src/components/layout/AccionPrincipalFab'
import { AvisoGuardado } from '@/core/ui/fw/AvisoGuardado'
import { EstadoDePantalla } from '@/core/ui/fw/EstadoDePantalla'
import { useAccionAvisos } from '@/features/notificaciones'
import { useAhoraArgentina } from '@/core/utils/useAhoraArgentina'
import { diaArgentina } from '@/core/utils/fecha'
import { diaDe, nombreLargo } from '@/features/calendario/semana'
import { puedeAbrir } from '@/core/auth/reglasDeRuta'
import { permisosDesde } from '@/core/auth/lib/permisos'
import { DepositoSesion } from '@/features/deposito-sesion'
import { usePuedeFiltrarNegativos } from '@/features/inventario/hooks/useStockPorDeposito'
import { usePendientesInicio } from '../hooks/usePendientesInicio'
import { useDashboardResumen } from '../api/queries'
import { ParaPrepararInicio } from './ParaPrepararInicio'
import { BloqueCargando, ErrorConReintentar, FilaDeInicio, HeroCargando, HeroDeInicio, ListaEnTarjeta, SeccionDeInicio } from './PiezasDeInicio'

/**
 * Inicio de depósito (dirección A, "Depósito / preparación"): lo que el depósito resuelve con sus permisos de hoy,
 * sin capacidades nuevas. Stock negativo (con CAP_MOVER_STOCK) y bajo el mínimo (MOD_STOCK, GET /Dashboard/summary) y compras
 * por recibir (MOD_COMPRAS, GET /Inicio/resumen). Cada bloque cubre cargando, error, vacío y sin permiso (no se muestra).
 */
export function InicioDeposito() {
  const c = useColors()
  const router = useRouter()
  const accionAvisos = useAccionAvisos()
  const menu = useMenuLeading()
  const insetInferior = useInsetInferior()
  const columna = useColumnaDeFormulario()
  const accionEnBarra = useAccionEnBarra('inicio')
  const { user, canDo, puedeMoverStock } = useAuthStore(useShallow((s) => ({ user: s.user, canDo: s.canDo, puedeMoverStock: s.hasCapability('CAP_MOVER_STOCK') })))
  const puedeFiltrarNegativos = usePuedeFiltrarNegativos()
  const ahora = useAhoraArgentina()
  const veStock = canDo('MOD_STOCK', 'read')
  const veCompras = canDo('MOD_COMPRAS', 'read')
  // Lo mismo que abre el tablero de picking (MOD_VIAJES + operar depósito o armar viajes): sin eso no se ofrece ni se consulta.
  const vePicking = puedeAbrir(permisosDesde(user?.permissions), '/logistica/picking')
  const dashboard = useDashboardResumen(veStock)
  const pendientes = usePendientesInicio()
  const nombre = user?.nombre || user?.username || ''

  const [refrescando, setRefrescando] = useState(false)
  const refrescar = useCallback(async () => {
    setRefrescando(true)
    await Promise.all([veStock ? dashboard.refetch() : null, pendientes.refetch()])
    setRefrescando(false)
  }, [dashboard, pendientes, veStock])

  const ir = (ruta: string) => () => irASeccion(router, ruta)
  const stockGuardado = conservaLoGuardado(dashboard.error, !!dashboard.data)
  const alertas = dashboard.data?.lowStockAlerts ?? null
  // Lo resuelve quien puede mover stock: a los demás no se les avisa algo que no pueden corregir (igual que la web).
  const enNegativo = puedeMoverStock ? dashboard.data?.negativeStock ?? 0 : 0
  const porRecibir = pendientes.compras?.porRecibir.cantidad ?? null

  const hero = !veStock ? null : dashboard.isLoading ? (
    <HeroCargando accessibilityLabel="Cargando el stock" />
  ) : dashboard.isError && !stockGuardado ? (
    <ErrorConReintentar texto="No se pudo cargar el stock." accessibilityLabel="Reintentar stock" onReintentar={() => dashboard.refetch()} />
  ) : (
    <HeroDeInicio
      testID="deposito-hero"
      etiqueta="Bajo el mínimo"
      atencion={!!alertas}
      cifra={alertas == null ? '—' : alertas === 0 ? 'Todo en orden' : plural(alertas, 'producto', 'productos')}
      meta={alertas ? 'Revisá el stock antes de preparar' : null}
    />
  )

  const stock = !veStock ? null : (
    <SeccionDeInicio titulo="Stock">
      <ListaEnTarjeta testID="deposito-stock">
        {enNegativo > 0 ? (
          <FilaDeInicio
            titulo={plural(enNegativo, 'producto con stock negativo', 'productos con stock negativo')}
            apoyo="Stock negativo"
            punto="peligro"
            // Filtrado solo para quien puede usar ese filtro; el resto abre Stock como siempre.
            onPress={ir(puedeFiltrarNegativos ? '/(tabs)/inventario/stock?negativos=true' : '/(tabs)/inventario/stock')}
          />
        ) : null}
        <FilaDeInicio
          titulo={alertas == null ? 'Alertas de stock' : plural(alertas, 'producto bajo el mínimo', 'productos bajo el mínimo')}
          apoyo="Alertas de stock"
          punto={alertas ? 'peligro' : 'neutro'}
          onPress={ir('/(tabs)/inventario/stock')}
        />
      </ListaEnTarjeta>
    </SeccionDeInicio>
  )

  const recibir = !veCompras ? null : pendientes.error ? (
    <SeccionDeInicio titulo="Por recibir">
      <ErrorConReintentar texto={pendientes.error.motivo ?? 'No se pudieron cargar las compras por recibir.'} accessibilityLabel="Reintentar compras" onReintentar={() => pendientes.refetch()} />
    </SeccionDeInicio>
  ) : porRecibir == null ? (
    <BloqueCargando accessibilityLabel="Cargando las compras por recibir" />
  ) : (
    <SeccionDeInicio titulo="Por recibir">
      <ListaEnTarjeta testID="deposito-recibir">
        <FilaDeInicio
          titulo={porRecibir === 0 ? 'Nada por recibir' : plural(porRecibir, 'compra confirmada', 'compras confirmadas')}
          apoyo="Sin recepción"
          punto={porRecibir ? 'info' : 'neutro'}
          onPress={ir('/(tabs)/compras?estado=Confirmado')}
        />
      </ListaEnTarjeta>
    </SeccionDeInicio>
  )

  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <TopBar
        logo
        lineasMultiples
        title={`Hola, ${nombre}`.trim()}
        subtitle={nombreLargo(diaDe(ahora))}
        leading={menu}
        accion={accionEnBarra}
        actions={[{ icon: Search, accessibilityLabel: 'Buscar', onPress: () => router.push('/buscar') }, accionAvisos]}
      />
      <ScrollView
        testID="deposito-scroll"
        contentContainerStyle={[{ padding: space[4], gap: space[5], paddingBottom: space[12] + insetInferior }, columna]}
        refreshControl={<RefreshControl refreshing={refrescando} onRefresh={refrescar} tintColor={c.brand} />}
      >
        <DepositoSesion />
        {stockGuardado ? <AvisoGuardado guardadoA={dashboard.dataUpdatedAt} /> : null}
        {!veStock && !veCompras && !vePicking ? (
          <EstadoDePantalla tipo="sinPermiso" titulo="Tu usuario no tiene tableros para mostrar" />
        ) : (
          <>
            {hero}
            {vePicking ? <ParaPrepararInicio hoy={diaArgentina(ahora)} /> : null}
            {stock}
            {recibir}
          </>
        )}
      </ScrollView>
    </View>
  )
}
