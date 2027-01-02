import React, { memo, useCallback, useState } from 'react'
import { FlashList } from '@shopify/flash-list'
import { useFiltroPersistente } from '@/core/hooks/useFiltroPersistente'
import { RefreshControl, ScrollView, Text, View } from 'react-native'
import { useRouter } from 'expo-router'
import { space, useColors } from '@/libs/theme'
import { useResponsive } from '@/libs/useResponsive'
import { ANCHO_DOS_PANELES, anchoDeLista } from '@/libs/paneles'
import { Notice, TopBar, formatImporte, useColumnaDeFormulario, useInsetInferior, useMenuLeading } from '@/core/ui/fw'
import { ConAccesosRapidos } from '@/src/components/layout/AccesosRapidos'
import { useAccionEnBarra } from '@/src/components/layout/AccionPrincipalFab'
import { AvisoGuardado } from '@/core/ui/fw/AvisoGuardado'
import { EstadoDePantalla } from '@/core/ui/fw/EstadoDePantalla'
import { conservaLoGuardado, esFallaDeRed } from '@/core/api/errores'
import { usePermissions } from '@/core/auth/RequirePermission'
import { BuscadorCartera } from '@/features/clientes/components/BuscadorCartera'
import { mensajeDelServidor } from '@/features/compras/lib/mensaje-error'
import { useProveedores } from '@/features/proveedores/hooks/useProveedores'
import { lineaDeProveedor, ProveedorCard } from '@/features/proveedores/components/ProveedorCard'
import { FichaProveedor } from '@/features/proveedores/components/FichaProveedor'
import { Esqueletos, FILAS_CARGANDO } from '@/core/ui/estados/Esqueletos'
import { avisar } from '@/core/avisos/avisar'
import { HojaEditarProveedor } from '@/features/proveedores/components/HojaEditarProveedor'
import { usePuedeCobrar } from '@/features/cuentas/lib/permiso'
import { TotalDeCartera } from '@/features/socios/components/TotalDeCartera'
import { FiltroChip } from '@/core/ui/fw/FiltroChip'
import { ORDEN_POR_SALDO, useEleccionPorSaldo } from '@/features/socios/hooks/useEleccionPorSaldo'
import { MenuDeSocio } from '@/features/socios/components/MenuDeSocio'
import { opcionesDeMenu } from '@/features/socios/lib/menuDeCartera'
import { saldosDelProveedor } from '@/features/socios/lib/saldo'
import type { PasoDeEdicion } from '@/features/socios/lib/edicion'
import type { SocioListDto } from '@/libs/api-client/types'

interface PropsFilaProveedor {
  proveedor: SocioListDto
  seleccionado: boolean
  onAbrir: (id: string) => void
  onMenu: (proveedor: SocioListDto) => void
  onSinTelefono: (proveedor: SocioListDto) => void
}

/** Fila memoizada: no se vuelve a pintar mientras el proveedor, su posición y los callbacks no cambien. */
const FilaProveedor = memo(function FilaProveedor({ proveedor, seleccionado, onAbrir, onMenu, onSinTelefono }: PropsFilaProveedor) {
  return (
    <ProveedorCard
      proveedor={proveedor}
      seleccionado={seleccionado}
      onPress={() => onAbrir(proveedor.id)}
      onMenu={() => onMenu(proveedor)}
      onSinTelefono={() => onSinTelefono(proveedor)}
    />
  )
})

/** Proveedores (láminas Proveedores y Tablet · Proveedores): lista buscable y ficha; alta y edición con los permisos de la web. */
function ProveedoresScreen() {
  const c = useColors()
  const router = useRouter()
  const leading = useMenuLeading()
  const { width } = useResponsive()
  const columna = useColumnaDeFormulario()
  const { canCreate, canRead, canUpdate } = usePermissions()
  const accionEnBarra = useAccionEnBarra('proveedores')
  const espacioBajoLista = space[6] + useInsetInferior()
  const [busqueda, setBusqueda] = useFiltroPersistente('proveedores.busqueda', '')
  const [abierto, setAbierto] = useState<string | null>(null)
  // La lista sin búsqueda ni filtros dice si se ven todos los saldos; sin elegir nada es el mismo pedido de la lista.
  const listaEntera = useProveedores('')
  const saldoALaVista = canRead('MOD_CC') && listaEntera.saldoTotal !== undefined
  const soloConDeuda = useEleccionPorSaldo('proveedores.conDeuda', saldoALaVista)
  const porSaldo = useEleccionPorSaldo('proveedores.porSaldo', saldoALaVista)
  const { proveedores, totalCount, saldoTotal, saldoAFavorTotal, isLoading, sinConexion, isRefetching, error, dataUpdatedAt, refetch, cargarMas } = useProveedores(busqueda, {
    ...(soloConDeuda?.activo ? { conDeuda: true } : {}),
    ...(porSaldo?.activo ? ORDEN_POR_SALDO : {}),
  })
  const sinRed = esFallaDeRed(error)
  const hayDatos = proveedores.length > 0
  const guardado = conservaLoGuardado(error, hayDatos)
  const dosPaneles = width >= ANCHO_DOS_PANELES

  const abrir = useCallback((id: string) => {
    if (dosPaneles) setAbierto(id)
    else router.push({ pathname: '/(tabs)/proveedores/[id]', params: { id } })
  }, [dosPaneles, router])
  // En dos paneles la primera ficha se ve sola, sin esperar un toque.
  const enFicha = abierto ?? (dosPaneles ? proveedores[0]?.id ?? null : null)

  const puedeComprar = canCreate('MOD_COMPRAS')
  const puedePagar = usePuedeCobrar()
  // Un solo menú y una sola hoja por pantalla. `visible` va aparte para no vaciar el menú mientras se cierra.
  const [menuDe, setMenuDe] = useState<{ proveedor: SocioListDto; visible: boolean } | null>(null)
  const [edicion, setEdicion] = useState<{ id: string; paso: PasoDeEdicion | null } | null>(null)
  const puedeEditar = useCallback((proveedor: SocioListDto) => !!proveedor.puedeEditar && canUpdate('MOD_PROVEEDORES'), [canUpdate])
  const abrirMenu = useCallback((proveedor: SocioListDto) => setMenuDe({ proveedor, visible: true }), [])
  const sinTelefono = useCallback((proveedor: SocioListDto) => {
    if (puedeEditar(proveedor)) setEdicion({ id: proveedor.id, paso: 'contacto' })
    else avisar('Sin teléfono', 'Este proveedor no tiene teléfono cargado.')
  }, [puedeEditar])

  const elegido = menuDe?.proveedor
  const saldosDelElegido = elegido?.puedeVerSaldo && canRead('MOD_CC') ? saldosDelProveedor(elegido) : null
  const opciones = elegido
    ? opcionesDeMenu({
        lado: 'proveedor',
        telefono: elegido.telefono,
        direccion: elegido.direccion,
        saldo: saldosDelElegido && saldosDelElegido.map(s => s && (s.palabra === 'Al día' ? s.palabra : `${s.palabra} ${formatImporte(s.monto)}`)).join('\n'),
        onVerCuenta: elegido.puedeVerCuentaCorriente ? () => router.push({ pathname: '/(tabs)/cuentas/[id]', params: { id: elegido.id } }) : null,
        onEditar: puedeEditar(elegido) ? () => setEdicion({ id: elegido.id, paso: 'elegir' }) : null,
        onOperar: puedeComprar ? () => router.push({ pathname: '/(tabs)/compras/nueva', params: { proveedor: elegido.id } } as never) : null,
        onCobrar: puedePagar ? () => router.push({ pathname: '/(tabs)/tesoreria/pagos/pagar', params: { socioId: elegido.id } }) : null,
      })
    : []

  const renderProveedor = useCallback(({ item }: { item: (typeof proveedores)[number] }) => (
    <FilaProveedor
      proveedor={item}
      seleccionado={dosPaneles && item.id === enFicha}
      onAbrir={abrir}
      onMenu={abrirMenu}
      onSinTelefono={sinTelefono}
    />
  ), [dosPaneles, enFicha, abrir, abrirMenu, sinTelefono])

  const lista = (
    <View style={{ flex: 1 }}>
      {error && !(sinRed && !hayDatos) ? (
        <View style={{ padding: space[4] }}>
          {guardado ? (
            <AvisoGuardado guardadoA={dataUpdatedAt || undefined} />
          ) : (
            <Notice tone="peligro">{mensajeDelServidor(error, 'No se pudo cargar la lista de proveedores.')}</Notice>
          )}
        </View>
      ) : null}
      {totalCount !== undefined ? <TotalDeCartera testID="pie-proveedores" lado="proveedor" saldoTotal={canRead('MOD_CC') ? saldoTotal : undefined} saldoAFavorTotal={canRead('MOD_CC') ? saldoAFavorTotal : undefined} total={totalCount} /> : null}
      <FlashList
        data={proveedores}
        keyExtractor={item => item.id}
        renderItem={renderProveedor}
        contentContainerStyle={{ paddingBottom: espacioBajoLista }}
        onEndReached={cargarMas}
        onEndReachedThreshold={0.5}
        refreshControl={<RefreshControl refreshing={isRefetching} onRefresh={() => { void refetch() }} tintColor={c.brandInk} />}
        ListEmptyComponent={
          isLoading ? (
            <View style={{ paddingHorizontal: space[4] }}>
              <Esqueletos bloques={FILAS_CARGANDO} />
            </View>
          ) : error || sinConexion ? (
            sinRed || sinConexion ? (
              <EstadoDePantalla tipo="sinConexion" titulo="No pudimos cargar los proveedores" accion={{ label: 'Reintentar', onPress: () => void refetch() }} />
            ) : undefined
          ) : (
            <EstadoDePantalla
              tipo="vacio"
              titulo={
                busqueda.trim()
                  ? 'Ningún proveedor coincide con la búsqueda.'
                  : soloConDeuda?.activo
                    ? 'No le debés a ningún proveedor.'
                    : 'Todavía no hay proveedores cargados.'
              }
            />
          )
        }
      />
    </View>
  )

  // P17 A (MC-28): el buscador y las pastillas usan la misma columna que la lista (en dos paneles, dentro de la columna de la lista).
  const buscador = (
    <View testID="buscador-proveedores" style={columna}>
      <BuscadorCartera sobre="pantalla" grande valor={busqueda} onCambio={setBusqueda} etiqueta="Buscar proveedor" placeholder="Nombre o CUIT" />
      {soloConDeuda && porSaldo ? (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          accessibilityLabel="Filtros de proveedores"
          style={{ flexGrow: 0 }}
          contentContainerStyle={{ gap: space[2], paddingHorizontal: space[4], paddingBottom: space[3], paddingTop: space[1] }}
        >
          {/* El orden va primero, como en Clientes: así no queda cortado en un teléfono angosto. */}
          <FiltroChip label="Mayor deuda primero" activo={porSaldo.activo} onPress={() => porSaldo.onCambio(!porSaldo.activo)} />
          <FiltroChip label="A los que les debo" activo={soloConDeuda.activo} onPress={() => soloConDeuda.onCambio(!soloConDeuda.activo)} />
        </ScrollView>
      ) : null}
    </View>
  )

  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <TopBar
        title="Proveedores"
        subtitle="A quién le compramos"
        leading={leading}
        accion={accionEnBarra}
      />
      {dosPaneles ? null : buscador}

      {dosPaneles ? (
        <View style={{ flex: 1, flexDirection: 'row' }}>
          <View testID="columna-lista-proveedores" style={{ width: anchoDeLista(width), borderRightWidth: 1, borderRightColor: c.border }}>{buscador}{lista}</View>
          <View style={{ flex: 1 }}>
            {enFicha ? (
              <FichaProveedor key={enFicha} id={enFicha} />
            ) : (
              <EstadoDePantalla tipo="vacio" titulo="Elegí un proveedor para ver su ficha." />
            )}
          </View>
        </View>
      ) : (
        lista
      )}

      <MenuDeSocio
        visible={!!menuDe?.visible}
        onClose={() => setMenuDe(m => m && { ...m, visible: false })}
        titulo={elegido?.razonSocial ?? ''}
        subtitulo={elegido ? lineaDeProveedor(elegido) : undefined}
        opciones={opciones}
      />
      {edicion ? <HojaEditarProveedor key={edicion.id} id={edicion.id} paso={edicion.paso} onClose={() => setEdicion(e => e && { ...e, paso: null })} /> : null}
    </View>
  )
}

/** En teléfono, la misma barra de abajo que Clientes, con "Nuevo proveedor" al centro. */
export default function ProveedoresScreenConBarra() {
  return (
    <ConAccesosRapidos activa="proveedores">
      <ProveedoresScreen />
    </ConAccesosRapidos>
  )
}
