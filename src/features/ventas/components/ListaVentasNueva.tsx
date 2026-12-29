import React, { memo, useCallback, useEffect, useMemo, useState } from 'react'
import { ActivityIndicator, SectionList, Text, View } from 'react-native'
import { useRouter } from 'expo-router'
import {
  Button, DocumentCard, Entrada, MontoProtagonista, Notice, Segmented, TopBar, TwoPane, chipForEstado, formatImporte, useMenuLeading,
  type SegmentedOption, useInsetInferior, StatusChip } from '@/core/ui/fw'
import { LISTA_LARGA_PROPS } from '@/core/ui/listaLargaProps'
import { avisar } from '@/core/avisos/avisar'
import { AvisoGuardado } from '@/core/ui/fw/AvisoGuardado'
import { EstadoDeConsulta, FILAS_CARGANDO } from '@/core/ui/estados'
import { conservaLoGuardado, esFallaDeRed } from '@/core/api/errores'
import { radii, space, typeScale, useColors } from '@/libs/theme'
import { useResponsive } from '@/libs/useResponsive'
import type { Venta } from '@/libs/api-client'
import type { BorradorVenta } from '@/libs/api-client/ventas'
import type { FiltroVentasRuta } from '@/features/listas/lib/filtroDeRuta'
import { agruparPorDia, entregaDe, horaDe } from '../lib/agruparPorDia'
import { identidadDeBorrador } from '../lib/borradorCliente'
import { useSinConexionSinDatos } from '@/core/network/sinConexion'
import { ListaBorradores } from './ListaBorradores'
import { useAccionEnBarra } from '@/src/components/layout/AccionPrincipalFab'
import { esEstadoVenta } from '@/core/constants/estados'
import { motivosDe } from '@/features/autorizaciones/lib/motivos'
import { codigoDeVenta } from '@/features/venta-nueva/lib/ventaGuardada'
import { useVentasListaNueva, type PestanaVentas } from '../hooks/useVentasListaNueva'
import { FiltrosDeVentas } from './FiltrosDeVentas'

const PESTANAS: SegmentedOption<PestanaVentas>[] = [
  { value: 'pedidos', label: 'Pedidos' },
  { value: 'presupuestos', label: 'Presupuestos' },
  { value: 'borradores', label: 'Borradores' },
]
/** El cliente se identifica por la dirección; el nombre va en línea aparte. */
function clienteDe(v: Venta): { direccion: string; nombre: string | null } {
  const nombre = v.nombreFantasiaCliente?.trim() || v.razonSocialCliente
  const direccion = v.direccionCliente?.trim()
  return direccion ? { direccion, nombre } : { direccion: nombre, nombre: null }
}

/**
 * Lo que va al lado de la hora: anulada, el motivo de anulación; por autorizar, el motivo (el
 * primero y cuántos más); si no, el día de entrega. Un servidor anterior no manda los motivos: el
 * día de entrega o solo la hora.
 */
function detalleDe(v: Venta): string | undefined {
  // El servidor solo lo manda con la venta anulada (9B, prioridad 3).
  const anulacion = v.motivoAnulacion?.trim()
  if (anulacion) return anulacion
  // El servidor solo lo manda mientras la venta espera autorización.
  const motivos = motivosDe(v.motivoPendienteAutorizacion)
  if (motivos.length) return `${motivos[0]!.texto}${motivos.length > 1 ? ` (+${motivos.length - 1})` : ''}`
  // Una venta ya entregada no tiene día de entrega por delante: "Entrega mañana" la contradice.
  if (esEstadoVenta(v.estado, 'Entregada')) return undefined
  return entregaDe(v.fechaEntrega) || undefined
}

/** Lo que queda por cobrar de un pedido en pie; null si no hay deuda o la venta no cuenta como plata. */
function saldoDe(v: Venta): number | null {
  if (esEstadoVenta(v.estado, 'Anulada', 'RechazadaAutorizacion')) return null
  return typeof v.saldo === 'number' && v.saldo > 0 ? v.saldo : null
}

/** El pie de la tarjeta: el saldo, si lo hay, y a continuación el detalle (motivo o día de entrega). */
function pieDe(v: Venta): string | undefined {
  const saldo = saldoDe(v)
  const detalle = detalleDe(v)
  if (saldo === null) return detalle
  return [`Saldo ${formatImporte(saldo)}`, detalle].filter(Boolean).join(' · ')
}

interface Props {
  /** Detalle embebido para el panel derecho en tablet horizontal. */
  detalle: (id: string, cerrar: () => void) => React.ReactNode
  /** El filtro con que la abrió una fila de Inicio. */
  filtroDeRuta?: FiltroVentasRuta | null
  /** Lo que la ruta pone arriba de los filtros, en las listas de pedidos y presupuestos; se desplaza con ellas. */
  encabezado?: React.ReactNode
}

/** Fila memoizada: no se vuelve a pintar mientras la venta y `onAbrir` no cambien. */
const FilaVenta = memo(function FilaVenta({ v, indice, onAbrir, elegida }: { v: Venta; indice: number; onAbrir: (id: string) => void; elegida?: boolean }) {
  return (
    <Entrada tipo="fila" indice={indice} style={{ marginBottom: space[3] }}>
      <DocumentCard
        numero={codigoDeVenta(v)}
        vendedor={v.vendedorNombre}
        {...clienteDe(v)}
        hora={horaDe(v.fecha)}
        detalle={pieDe(v)}
        pieCompleto
        importe={v.totalAmount}
        chip={chipForEstado('venta', v.estado)}
        seleccionado={elegida}
        onPress={() => onAbrir(v.id)}
      />
    </Entrada>
  )
})

/** Lista de ventas con el formato nuevo (láminas Ventas y TabVentas). Detrás del switch de la venta nueva. */
export function ListaVentasNueva({ detalle, filtroDeRuta = null, encabezado }: Props) {
  const espacioBajoLista = space[12] * 2 + useInsetInferior()
  const accionEnBarra = useAccionEnBarra('ventas')
  const c = useColors()
  const router = useRouter()
  const leading = useMenuLeading()
  const { isTabletLandscape } = useResponsive()
  const [elegida, setElegida] = useState<string | null>(null)
  const l = useVentasListaNueva(filtroDeRuta)
  const q = l.ventasQuery
  // Tablet: si el filtro (también el que llega de Inicio) saca la venta abierta, se cierra su detalle.
  useEffect(() => {
    if (elegida && q.data && !q.isFetching && !l.ventas.some((v) => v.id === elegida)) setElegida(null)
  }, [elegida, q.data, q.isFetching, l.ventas])

  const abrir = useCallback((id: string) => {
    if (isTabletLandscape) setElegida(id)
    else router.push(`/(tabs)/ventas/${id}` as never)
  }, [isTabletLandscape, router])
  const secciones = useMemo(() => agruparPorDia(l.ventas, (v) => v.fecha), [l.ventas])
  // Solo con el detalle al lado hay una fila elegida; en teléfono la fila no lleva estado de selección.
  const renderVenta = useCallback(
    ({ item, index }: { item: Venta; index: number }) => (
      <FilaVenta v={item} indice={index} onAbrir={abrir} elegida={isTabletLandscape ? item.id === elegida : undefined} />
    ),
    [abrir, isTabletLandscape, elegida],
  )

  // Desde forward-system #883 el borrador guarda si se armaba un pedido o un presupuesto y se retoma
  // como tal. Un servidor anterior no lo manda (todo borrador es presupuesto ahí): se pregunta.
  const retomar = (b: BorradorVenta) => {
    const ir = (tipo: 'Pedido' | 'Presupuesto') => router.push(`/(tabs)/ventas/nueva?borrador=${b.id}&tipo=${tipo}` as never)
    if (b.tipoOperacion === 'Pedido' || b.tipoOperacion === 'Presupuesto') return ir(b.tipoOperacion)
    avisar('Retomar borrador', identidadDeBorrador(b).titulo, [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Como presupuesto', onPress: () => ir('Presupuesto') },
      { text: 'Como pedido', onPress: () => ir('Pedido') },
    ])
  }

  const secundario = [typeScale.secundario, { color: c.textSecondary }]
  const esBorradores = l.pestana === 'borradores'
  const sinRed = esFallaDeRed(q.error)
  const guardado = conservaLoGuardado(q.error, l.ventas.length > 0)
  const reintentar = { label: 'Reintentar', onPress: () => { void l.refrescar() } }
  const bq = l.borradoresQuery
  // Sin red y sin nada guardado la consulta queda en pausa (sin error): también es "sin conexión".
  const ventasEnPausa = useSinConexionSinDatos(q)
  const borradoresEnPausa = useSinConexionSinDatos(bq)
  const ventasSinConexion = (q.isError && sinRed) || ventasEnPausa
  const borradoresSinConexion = (bq.isError && esFallaDeRed(bq.error)) || borradoresEnPausa

  const contadorPorAutorizar = l.estado === 'todos' && l.totales && l.totales.porAutorizar > 0 ? l.totales.porAutorizar : null
  const filtros = (
    <View style={{ gap: space[3], paddingBottom: space[2] }}>
      {encabezado}
      <FiltrosDeVentas
        busqueda={l.busqueda}
        onBusqueda={l.setBusqueda}
        estado={l.estado}
        onEstado={l.setEstado}
        periodo={l.periodo}
        onPeriodo={l.setPeriodo}
        porAutorizar={contadorPorAutorizar}
      />
      {l.totales ? (
        <View testID="totales-lista" style={{ gap: space[3], padding: space[5], borderRadius: radii.tarjetaPlana, backgroundColor: c.surface }}>
          <Text style={[typeScale.secundario, { color: c.textSecondary }]}>{l.totales.rotulo}</Text>
          <MontoProtagonista color={c.text}>{l.totales.importe}</MontoProtagonista>
          {l.totales.porAutorizar > 0 ? <StatusChip estado="porAutorizar" label={`${l.totales.porAutorizar} por autorizar`} /> : null}
        </View>
      ) : null}
      {l.contador ? <Text style={secundario}>{l.contador}</Text> : null}
      {/* Con ventas a la vista el error va arriba de ellas; sin red y sin nada que mostrar, la pantalla entera (abajo). */}
      {q.isError && !(sinRed && l.ventas.length === 0) ? (
        <View style={{ gap: space[2] }}>
          {guardado ? (
            <AvisoGuardado guardadoA={q.dataUpdatedAt || undefined} />
          ) : (
            <Notice tone="peligro">No se pudieron cargar las ventas.</Notice>
          )}
          <Button label={reintentar.label} variant="secundario" onPress={reintentar.onPress} />
        </View>
      ) : null}
    </View>
  )

  const listaVentas = (
    <SectionList {...LISTA_LARGA_PROPS}
      sections={secciones}
      keyExtractor={(v) => v.id}
      ListHeaderComponent={filtros}
      contentContainerStyle={{ flexGrow: 1, padding: space[4], paddingBottom: espacioBajoLista }}
      renderSectionHeader={({ section }) => (
        <Text accessibilityRole="header" style={[typeScale.cuerpoDestacado, { color: c.text, backgroundColor: c.bg, paddingVertical: space[2] }]}>{section.titulo}</Text>
      )}
      renderItem={renderVenta}
      onEndReached={() => { if (q.hasNextPage && !q.isFetchingNextPage) void q.fetchNextPage() }}
      onEndReachedThreshold={0.4}
      refreshing={q.isRefetching}
      onRefresh={() => { void l.refrescar() }}
      ListEmptyComponent={
        // Con error del servidor el aviso va arriba (filtros); sin red y sin ventas, la pantalla entera.
        <EstadoDeConsulta
          cargando={q.isLoading}
          esqueleto={FILAS_CARGANDO}
          sinConexion={ventasSinConexion}
          error={ventasSinConexion ? q.error : undefined}
          tituloError="No pudimos cargar las ventas"
          onReintentar={reintentar.onPress}
          vacio={!q.isError}
          tituloVacio="No hay ventas con estos filtros."
        />
      }
      ListFooterComponent={q.isFetchingNextPage ? <ActivityIndicator color={c.brand} /> : undefined}
    />
  )

  const listaBorradores = (
    <ListaBorradores
      borradores={l.borradores}
      cargando={bq.isLoading}
      error={bq.isError}
      sinConexion={borradoresSinConexion}
      onReintentar={() => { void bq.refetch() }}
      onSeguir={retomar}
    />
  )

  // P17 A (MV-26, MC-28): en tablet horizontal el selector de pestañas va en la columna de la lista, no cruza los dos paneles.
  const selector = (
    <View testID="selector-pestanas" style={{ paddingHorizontal: space[4], paddingTop: space[3] }}>
      <Segmented accessibilityLabel="Pestaña" options={PESTANAS} value={l.pestana} onChange={(p) => { l.setPestana(p); setElegida(null) }} />
    </View>
  )

  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      {/* On a phone "Nueva venta" is the centre button of the bottom bar; on a tablet it sits here, beside the title. */}
      <TopBar title="Ventas" leading={leading} accion={accionEnBarra} />
      {isTabletLandscape ? null : selector}
      <TwoPane
        list={
          <View style={{ flex: 1 }}>
            {isTabletLandscape ? selector : null}
            {esBorradores ? listaBorradores : listaVentas}
          </View>
        }
        detail={isTabletLandscape && elegida ? detalle(elegida, () => setElegida(null)) : null}
        emptyDetail={<View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: space[6] }}><Text style={secundario}>Elegí una venta para ver el detalle.</Text></View>}
      />
    </View>
  )
}
