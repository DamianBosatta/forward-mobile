import { LISTA_LARGA_PROPS } from '@/core/ui/listaLargaProps'
import React, { useCallback, useEffect, useMemo, useState } from 'react'
import { useFiltroPersistente } from '@/core/hooks/useFiltroPersistente'
import { RefreshControl, SectionList, Text, View } from 'react-native'
import { useRouter } from 'expo-router'
import { opcionDeRuta, useParametrosDeRuta } from '@/core/navigation/parametrosDeRuta'
import { space, typeScale, useColors } from '@/libs/theme'
import { useResponsive } from '@/libs/useResponsive'
import { Notice, TopBar, formatImporte, useColumnaDeFormulario, useInsetInferior, useMenuLeading } from '@/core/ui/fw'
import { useAccionEnBarra } from '@/src/components/layout/AccionPrincipalFab'
import { AvisoGuardado } from '@/core/ui/fw/AvisoGuardado'
import { EstadoDePantalla } from '@/core/ui/fw/EstadoDePantalla'
import { conservaLoGuardado, esFallaDeRed } from '@/core/api/errores'
import { useCartera } from '@/features/clientes/hooks/useCartera'
import { FilaCliente } from '@/features/clientes/components/FilaCliente'
import { BuscadorCartera } from '@/features/clientes/components/BuscadorCartera'
import { FiltrosCartera, SIN_FILTROS, type FiltrosDeCartera } from '@/features/clientes/components/FiltrosCartera'
import { direccionDeEntrega } from '@/core/utils/cliente'
import { usePermissions } from '@/core/auth/RequirePermission'
import { avisar } from '@/core/avisos/avisar'
import { lineaDeCliente } from '@/features/clientes/components/ClienteCard'
import { HojaEditarCliente } from '@/features/clientes/components/HojaEditarCliente'
import { useVenderA } from '@/features/venta-nueva/hooks/useVenderA'
import { usePuedeCobrar } from '@/features/cuentas/lib/permiso'
import { TotalDeCartera } from '@/features/socios/components/TotalDeCartera'
import { MenuDeSocio } from '@/features/socios/components/MenuDeSocio'
import { opcionesDeMenu } from '@/features/socios/lib/menuDeCartera'
import { saldoEnPalabras } from '@/features/socios/lib/saldo'
import type { PasoDeEdicion } from '@/features/socios/lib/edicion'
import type { SocioListDto } from '@/libs/api-client/types'
import { seccionesPorLetra } from '@/features/clientes/lib/secciones'
import { DeudoresClientes } from '@/features/deudores/components/DeudoresClientes'
import { usePuedeVerDeudores } from '@/features/deudores/lib/permiso'
import { FichaCliente } from '@/features/clientes/components/FichaCliente'
import { EstadoDeConsulta, FILAS_CARGANDO } from '@/core/ui/estados'
import { ConAccesosRapidos } from '@/src/components/layout/AccesosRapidos'
import { mensajeDelServidor } from '@/features/compras/lib/mensaje-error'
import { useRefrescarAlEnfocar } from '@/core/hooks/useRefrescarAlEnfocar'

/** Desde este ancho la lista y la ficha van lado a lado (plan §8). */
const ANCHO_DOS_PANELES = 900
/** Valor del parametro de ruta `filtro` que abre la pestana Clientes en Deudores (lo usa Inicio). */
export const FILTRO_DEUDORES = 'deudores'

/** Clientes (láminas Clientes y TabClientes): la cartera del vendedor, por dirección de entrega. */
function ClientesScreen() {
  const c = useColors()
  const accionEnBarra = useAccionEnBarra('clientes')
  const espacioBajoLista = space[6] + useInsetInferior()
  const router = useRouter()
  const menu = useMenuLeading()
  const { width } = useResponsive()
  const columna = useColumnaDeFormulario()
  const [busqueda, setBusqueda] = useFiltroPersistente('socios.busqueda', '')
  const [abierto, setAbierto] = useState<string | null>(null)
  const [filtros, setFiltros] = useFiltroPersistente<FiltrosDeCartera>('socios.filtros', SIN_FILTROS)
  const { clientes, totalCount, saldoTotal, isLoading, isRefetching, error, dataUpdatedAt, refetch, cargarMas } = useCartera(busqueda, filtros, { ordenarPor: 'Direccion' })
  const secciones = useMemo(() => seccionesPorLetra(clientes), [clientes])
  const sinRed = esFallaDeRed(error)
  const hayDatos = clientes.length > 0
  const guardado = conservaLoGuardado(error, hayDatos)
  // "Deudores": los clientes que deben (`GET /deudas/clientes`, MOD_PAGOS:Read). El servidor acota al vendedor.
  const puedeVerDeudores = usePuedeVerDeudores()
  const [soloDeudores, setSoloDeudores] = useFiltroPersistente('socios.soloDeudores', false)
  // `?filtro=deudores` (p. ej. desde Inicio) abre directo en Deudores; sin el permiso se ignora.
  const { filtro } = useParametrosDeRuta({ filtro: opcionDeRuta([FILTRO_DEUDORES]) })
  useEffect(() => {
    if (filtro === FILTRO_DEUDORES && puedeVerDeudores) setSoloDeudores(true)
  }, [filtro, puedeVerDeudores, setSoloDeudores])
  const verDeudores = (soloDeudores || (filtro === FILTRO_DEUDORES)) && puedeVerDeudores
  const filtrando = filtros.conDeudaVencida || !!filtros.localidad
  const dosPaneles = width >= ANCHO_DOS_PANELES
  // En dos paneles la primera ficha se ve sola, sin esperar un toque.
  const enFicha = abierto ?? (dosPaneles && !verDeudores ? clientes[0]?.id ?? null : null)

  const { canUpdate } = usePermissions()
  const venderA = useVenderA()
  const puedeCobrar = usePuedeCobrar()
  // Un solo menú y una sola hoja por pantalla. `visible` va aparte para no vaciar el menú mientras se cierra.
  const [menuDe, setMenuDe] = useState<{ cliente: SocioListDto; visible: boolean } | null>(null)
  const [edicion, setEdicion] = useState<{ id: string; paso: PasoDeEdicion | null } | null>(null)
  const puedeEditar = useCallback((cliente: SocioListDto) => !!cliente.puedeEditar && canUpdate('MOD_CLIENTES'), [canUpdate])
  const abrirMenu = useCallback((cliente: SocioListDto) => setMenuDe({ cliente, visible: true }), [])
  const sinTelefono = useCallback((cliente: SocioListDto) => {
    if (puedeEditar(cliente)) setEdicion({ id: cliente.id, paso: 'contacto' })
    else avisar('Sin teléfono', 'Este cliente no tiene teléfono cargado.')
  }, [puedeEditar])

  const elegido = menuDe?.cliente
  const saldoElegido = elegido?.puedeVerSaldo ? saldoEnPalabras(elegido.saldoAmount, 'cliente') : null
  const opciones = elegido
    ? opcionesDeMenu({
        lado: 'cliente',
        telefono: elegido.telefono,
        direccion: elegido.direccion,
        saldo: saldoElegido && (saldoElegido.palabra === 'Al día' ? 'Al día' : `${saldoElegido.palabra} ${formatImporte(saldoElegido.monto)}`),
        onVerCuenta: elegido.puedeVerCuentaCorriente ? () => router.push({ pathname: '/(tabs)/cuentas/[id]', params: { id: elegido.id } }) : null,
        onEditar: puedeEditar(elegido) ? () => setEdicion({ id: elegido.id, paso: 'elegir' }) : null,
        onOperar: venderA ? () => router.push(venderA(elegido.id) as never) : null,
        onCobrar: elegido.puedeVerCuentaCorriente && puedeCobrar ? () => router.push({ pathname: '/(tabs)/cuentas/cobro', params: { socioId: elegido.id } }) : null,
      })
    : []

  const abrir = useCallback((id: string) => {
    if (dosPaneles) setAbierto(id)
    else router.push({ pathname: '/(tabs)/socios/[id]', params: { id } })
  }, [dosPaneles, router])
  const renderCliente = useCallback(({ item, index, section }: { item: (typeof clientes)[number]; index: number; section: { data: readonly unknown[] } }) => (
    <FilaCliente
      variante="lista"
      primera={index === 0}
      ultima={index === section.data.length - 1}
      cliente={item}
      seleccionado={dosPaneles && item.id === enFicha}
      onAbrir={abrir}
      onMenu={abrirMenu}
      onSinTelefono={sinTelefono}
    />
  ), [dosPaneles, enFicha, abrir, abrirMenu, sinTelefono])

  // Con permiso del export, la cuenta de un deudor lleva "Estado de cuenta" para compartir por WhatsApp.
  const listaDeudores = (
    <DeudoresClientes
      onAbrir={id => {
        if (dosPaneles) setAbierto(id)
        else router.push({ pathname: '/(tabs)/cuentas/[id]', params: { id } })
      }}
    />
  )

  const lista = verDeudores ? listaDeudores : (
    <View style={{ flex: 1 }}>
      {error && !(sinRed && !hayDatos) ? (
        <View style={{ padding: space[4] }}>
          {guardado ? (
            <AvisoGuardado guardadoA={dataUpdatedAt || undefined} />
          ) : (
            <Notice tone="peligro">{mensajeDelServidor(error, 'No se pudo cargar la cartera.')}</Notice>
          )}
        </View>
      ) : null}
      {totalCount !== undefined ? <TotalDeCartera testID="pie-clientes" lado="cliente" saldoTotal={saldoTotal} total={totalCount} /> : null}
      <SectionList {...LISTA_LARGA_PROPS}
        // Sticky headers: with no sections (loading) React Native lets the Android content view clip and turns
        // clipping off once the cartera arrives; that toggle loses detached children and the next Fabric insert
        // crashes the app (Sentry FORWARD-MOBILE-Z). This list never clips.
        removeClippedSubviews={false}
        sections={secciones}
        keyExtractor={item => item.id}
        stickySectionHeadersEnabled
        contentContainerStyle={{ paddingBottom: espacioBajoLista }}
        renderSectionHeader={({ section }) => (
          <View testID={`encabezado-letra-${section.title}`} accessibilityRole="header" style={{ paddingHorizontal: space[4], paddingTop: space[3], paddingBottom: space[2], backgroundColor: c.bg }}>
            <Text style={{ ...typeScale.etiqueta, color: c.textSecondary }}>{section.title}</Text>
          </View>
        )}
        renderItem={renderCliente}

        onEndReached={cargarMas}
        onEndReachedThreshold={0.5}
        refreshControl={<RefreshControl refreshing={isRefetching} onRefresh={() => { void refetch() }} tintColor={c.brandInk} />}
        ListEmptyComponent={
          // Con error del servidor la lista queda sin nada y el aviso va arriba; sin red, la pantalla entera.
          <EstadoDeConsulta
            cargando={isLoading}
            esqueleto={FILAS_CARGANDO}
            error={error && sinRed ? error : undefined}
            tituloError="No pudimos cargar los clientes"
            onReintentar={() => void refetch()}
            vacio={!error}
            tituloVacio={
              busqueda.trim()
                ? 'Ningún cliente coincide con la búsqueda.'
                : filtrando
                  ? 'Ningún cliente coincide con los filtros.'
                  : 'Todavía no hay clientes en tu cartera.'
            }
          />
        }
      />
      {/* "Nuevo cliente" no va sobre la lista: en teléfono es el "+" central de la barra inferior; en tablet, al lado del título. */}
    </View>
  )

  // P17 A (MC-28): buscador y pestañas usan la misma columna que la lista (en dos paneles, dentro de la columna de la lista).
  const encabezado = (
    <View testID="encabezado-clientes" style={columna}>
      {verDeudores ? null : <BuscadorCartera sobre="pantalla" grande valor={busqueda} onCambio={setBusqueda} />}
      <FiltrosCartera
        sobre="pantalla"
        valor={filtros}
        onCambio={setFiltros}
        totalCartera={verDeudores || filtrando || busqueda.trim() ? undefined : totalCount}
        deudores={puedeVerDeudores ? { activo: verDeudores, onCambio: setSoloDeudores } : undefined}
      />
    </View>
  )

  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <TopBar
        title="Clientes"
        subtitle={verDeudores ? 'Deudores' : 'Mi cartera'}
        leading={menu}
        accion={accionEnBarra}
      />
      {dosPaneles ? null : encabezado}

      {dosPaneles ? (
        <View style={{ flex: 1, flexDirection: 'row' }}>
          <View testID="columna-lista-clientes" style={{ width: 420, borderRightWidth: 1, borderRightColor: c.border }}>{encabezado}{lista}</View>
          <View style={{ flex: 1 }}>
            {enFicha ? (
              <FichaCliente key={enFicha} id={enFicha} />
            ) : (
              <EstadoDePantalla tipo="vacio" titulo="Elegí un cliente para ver su ficha." />
            )}
          </View>
        </View>
      ) : (
        lista
      )}

      <MenuDeSocio
        visible={!!menuDe?.visible}
        onClose={() => setMenuDe(m => m && { ...m, visible: false })}
        titulo={elegido ? direccionDeEntrega(elegido) : ''}
        subtitulo={elegido ? lineaDeCliente(elegido) : undefined}
        opciones={opciones}
      />
      {edicion ? <HojaEditarCliente key={edicion.id} id={edicion.id} paso={edicion.paso} onClose={() => setEdicion(e => e && { ...e, paso: null })} /> : null}
    </View>
  )
}

export default function ClientesScreenConBarra() {
  useRefrescarAlEnfocar()
  return (
    <ConAccesosRapidos activa="clientes">
      <ClientesScreen />
    </ConAccesosRapidos>
  )
}
