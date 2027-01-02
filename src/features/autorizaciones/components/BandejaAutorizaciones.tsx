import React, { useCallback, useMemo, useState } from 'react'
import { useFiltroPersistente } from '@/core/hooks/useFiltroPersistente'
import { FlatList, Pressable, Text, View, type StyleProp, type TextStyle } from 'react-native'
import { LISTA_LARGA_PROPS } from '@/core/ui/listaLargaProps'
import { useRouter } from 'expo-router'
import { Button, FiltroChip, Notice, StatusChip, TopBar, TotalsRow, TwoPane, formatImporte, useMenuLeading, useInsetInferior } from '@/core/ui/fw'
import { radii, space, typeScale, useColors } from '@/libs/theme'
import { useResponsive } from '@/libs/useResponsive'
import { usePendientesAutorizacion, type VentaPendienteAutorizacion } from '@/libs/api-client/ventas'
import { useAuthStore } from '@/core/auth/store/auth.store'
import { formatRelativeTime } from '@/core/utils/fecha'
import { AvisoGuardado } from '@/core/ui/fw/AvisoGuardado'
import { EstadoDePantalla } from '@/core/ui/fw/EstadoDePantalla'
import { conservaLoGuardado, esFallaDeRed } from '@/core/api/errores'
import { useSinConexionSinDatos } from '@/core/network/sinConexion'
import { mensajeDelServidor } from '@/features/compras/lib/mensaje-error'
import { filtrosConConteo, motivosDe, pideRazon, tieneMotivo, type ClaveMotivo } from '../lib/motivos'
import { DecisionSheet, type Decision } from './DecisionSheet'
import { MotivoDeshabilitado } from '@/core/ui/fw/MotivoDeshabilitado'
import { HeroSaldo } from '@/features/clientes/components/SaldoDelCliente'
import { Esqueletos } from '@/core/ui/estados/Esqueletos'
import { HayEnOtrosDepositos, useDepositoSesionEfectivo, usePuedeElegirDeposito } from '@/features/deposito-sesion'
import { usePendientesEnOtrosDepositos } from '../api/queries'

/** Total de la bandeja: solo si todas las ventas son de la misma moneda; si no, no hay una cifra honesta. */
export function totalDeBandeja(lista: VentaPendienteAutorizacion[]): number | null {
  if (lista.length === 0) return null
  const moneda = lista[0]!.totalCurrency
  if (lista.some((v) => v.totalCurrency !== moneda)) return null
  return lista.reduce((s, v) => s + v.totalAmount, 0)
}

/**
 * Hero "Por autorizar" (propuesta "Finanzas como venta", frame 16): la cifra es el total solo si todas son de la
 * misma moneda; si no, la cantidad. Debajo, la cantidad y la más antigua: todo sale de la misma bandeja.
 */
export function heroDeBandeja(lista: VentaPendienteAutorizacion[]): { cifra: string; meta: string } | null {
  if (lista.length === 0) return null
  const total = totalDeBandeja(lista)
  const masAntigua = lista.reduce((a, v) => (new Date(v.fechaPendiente).getTime() < new Date(a.fechaPendiente).getTime() ? v : a))
  const ventas = lista.length === 1 ? 'venta' : 'ventas'
  const antigua = `la más antigua, ${formatRelativeTime(masAntigua.fechaPendiente)}`
  return total !== null
    ? { cifra: formatImporte(total), meta: `${lista.length} ${ventas} · ${antigua}` }
    : { cifra: String(lista.length), meta: `${ventas} · ${antigua}` }
}

/** Esqueletos de la bandeja cargando (frame 18): el hero y una tarjeta. */
const BANDEJA_CARGANDO = [{ alto: 116, radio: 24, testID: 'esqueleto-hero' }, { alto: 180, testID: 'esqueleto-tarjeta' }]

/**
 * Dirección como título y el nombre (fantasía · razón social, sin repetir) aparte, como la lámina.
 * Llegan por separado desde forward-system #884; un servidor anterior solo manda el nombre compuesto.
 */
export function clienteDeBandeja(v: VentaPendienteAutorizacion): { titulo: string; nombre: string | null } {
  const direccion = v.direccionCliente?.trim()
  const nombres = [...new Set([v.nombreFantasiaCliente?.trim(), v.razonSocialCliente?.trim()].filter((n): n is string => !!n))]
  if (direccion) return { titulo: direccion, nombre: nombres.join(' · ') || null }
  if (!nombres.length) return { titulo: v.clienteDisplayName, nombre: null }
  return { titulo: nombres[0]!, nombre: nombres.slice(1).join(' · ') || null }
}

interface Props {
  /** Detalle embebido para el panel derecho en tablet horizontal. */
  detalle: (id: string, cerrar: () => void) => React.ReactNode
  /** Ruta del detalle en teléfono. */
  rutaDetalle: (id: string) => string
}

interface TarjetaProps {
  v: VentaPendienteAutorizacion
  c: ReturnType<typeof useColors>
  secundario: StyleProp<TextStyle>
  abrir: (id: string) => void
  puedeDecidir: boolean
  onDecidir: (v: VentaPendienteAutorizacion, decision: Decision) => void
}

/** Tarjeta de una venta por autorizar. Memoizada: la lista no la vuelve a pintar si no cambió su venta. */
const TarjetaAutorizacion = React.memo(function TarjetaAutorizacion({ v, c, secundario, abrir, puedeDecidir, onDecidir }: TarjetaProps) {
  const conRazon = pideRazon(v.motivoPendienteAutorizacion)
  const cliente = clienteDeBandeja(v)
    return (
      <View style={{ marginBottom: space[3], padding: space[5], gap: space[2], borderRadius: radii.tarjetaGrande, backgroundColor: c.surface }}>
        <Pressable accessibilityRole="button" accessibilityLabel={`Ver la venta de ${v.clienteDisplayName}`} onPress={() => abrir(v.id)} style={{ gap: space[1], minHeight: 44 }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: space[2] }}>
            <Text numberOfLines={1} style={[secundario, { flexShrink: 1 }]}>{v.codigoPedido ? `${v.codigoPedido} · ${v.vendedorNombre}` : v.vendedorNombre}</Text>
            <Text style={secundario}>{formatRelativeTime(v.fechaPendiente)}</Text>
          </View>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', gap: space[2] }}>
            <Text numberOfLines={2} style={[typeScale.cuerpoDestacado, { color: c.text, flex: 1 }]}>{cliente.titulo}</Text>
          </View>
          {cliente.nombre ? <Text numberOfLines={1} style={[typeScale.secundario, { color: c.text }]}>{cliente.nombre}</Text> : null}
          {/* Pastillas cortas con texto (la lámina); la frase de cada motivo está en el detalle. */}
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space[2] }}>
            {motivosDe(v.motivoPendienteAutorizacion).map((m) => <StatusChip key={m.clave} estado="porAutorizar" label={m.filtro} />)}
          </View>
          <TotalsRow label="Total" importe={v.totalAmount} />
        </Pressable>
        {puedeDecidir ? (
        <View style={{ flexDirection: 'row', gap: space[3] }}>
          <View style={{ flex: 1 }}><Button label="Rechazar" variant="secundario" accessibilityLabel={`Rechazar la venta de ${v.clienteDisplayName}`} onPress={() => { onDecidir(v, 'rechazar') }} /></View>
          <View style={{ flex: 1 }}>
            {conRazon
              ? <Button label="Revisar" accessibilityLabel={`Revisar la venta de ${v.clienteDisplayName}`} onPress={() => abrir(v.id)} />
              : <Button label="Autorizar" accessibilityLabel={`Autorizar la venta de ${v.clienteDisplayName}`} onPress={() => { onDecidir(v, 'autorizar') }} />}
          </View>
        </View>
        ) : null}
      </View>
    )
})

/** Bandeja de autorizaciones (láminas Autorizaciones y TabAutorizaciones; propuesta "Finanzas como venta", frames 16 a 18). */
export function BandejaAutorizaciones({ detalle, rutaDetalle }: Props) {
  const insetInferior = useInsetInferior()
  const c = useColors()
  const router = useRouter()
  const leading = useMenuLeading()
  const { isTabletLandscape } = useResponsive()
  const puede = useAuthStore((s) => s.hasCapability('CAP_AUTORIZAR_VENTA'))
  // La web solo deja decidir con la capacidad Y modificar Ventas (VentaGestionDetail.tsx:146-149).
  const puedeDecidir = useAuthStore((s) => s.hasCapability('CAP_AUTORIZAR_VENTA') && s.canDo('MOD_VENTAS', 'update'))
  const q = usePendientesAutorizacion(puede)
  const [filtro, setFiltro] = useFiltroPersistente<ClaveMotivo | 'todas'>('autorizaciones.filtro', 'todas')
  const [elegida, setElegida] = useState<string | null>(null)
  const [decidiendo, setDecidiendo] = useState<{ venta: VentaPendienteAutorizacion; decision: Decision } | null>(null)

  const [aviso, setAviso] = useState<string | null>(null)

  const lista = q.data ?? []
  const sinRed = q.isError && esFallaDeRed(q.error)
  const guardado = conservaLoGuardado(q.error, lista.length > 0)
  const sinConexion = useSinConexionSinDatos(q) && puede
  const visibles = lista.filter((v) => tieneMotivo(v.motivoPendienteAutorizacion, filtro))
  const hero = heroDeBandeja(visibles)
  // Con la bandeja cargada y vacía no hay nada que elegir: el panel derecho no lo pide.
  const sinVentas = lista.length === 0 && !q.isLoading && !q.isError && !sinConexion
  const veTodos = usePuedeElegirDeposito()
  const enOtros = usePendientesEnOtrosDepositos(useDepositoSesionEfectivo(), puede && veTodos && sinVentas && !q.isFetching)
  const secundario = useMemo(() => [typeScale.secundario, { color: c.textSecondary }], [c.textSecondary])

  const abrir = useCallback((id: string) => {
    setAviso(null)
    if (isTabletLandscape) setElegida(id)
    else router.push(rutaDetalle(id) as never)
  }, [isTabletLandscape, router, rutaDetalle])

  const encabezado = (
    <View style={{ gap: space[3], paddingBottom: space[3] }}>
      {hero ? (
        <HeroSaldo
          titulo="Por autorizar"
          saldo={0}
          cifra={hero.cifra}
          meta={hero.meta}
          vencido={null}
          tope={null}
          disponible={null}
          accessibilityLabel={`Por autorizar: ${hero.cifra}, ${hero.meta}`}
        />
      ) : null}
      {puedeDecidir ? null : (
        <MotivoDeshabilitado testID="motivo-sin-decidir">Para decidir necesitás el permiso de modificar ventas.</MotivoDeshabilitado>
      )}
      {/* Sin ventas por autorizar no hay nada que filtrar: "Todas · 0" solo es ruido. */}
      {lista.length > 0 ? (
      <View accessibilityRole="radiogroup" accessibilityLabel="Motivo" style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space[2] }}>
        {filtrosConConteo(lista).map((f) => (
          <FiltroChip
            key={f.clave}
            rol="radio"
            label={`${f.label} · ${f.cantidad}`}
            accessibilityLabel={`${f.label}: ${f.cantidad}`}
            activo={f.clave === filtro}
            onPress={() => setFiltro(f.clave)}
          />
        ))}
      </View>
      ) : null}
      {aviso ? <Notice tone="peligro">{aviso}</Notice> : null}
      {guardado ? <AvisoGuardado guardadoA={q.dataUpdatedAt || undefined} /> : null}
    </View>
  )

  const onDecidir = useCallback((venta: VentaPendienteAutorizacion, decision: Decision) => {
    setAviso(null)
    setDecidiendo({ venta, decision })
  }, [])

  const renderItem = useCallback(({ item }: { item: VentaPendienteAutorizacion }) => (
    <TarjetaAutorizacion v={item} c={c} secundario={secundario} abrir={abrir} puedeDecidir={puedeDecidir} onDecidir={onDecidir} />
  ), [c, secundario, abrir, puedeDecidir, onDecidir])


  const cuerpo = !puede ? (
    <View style={{ padding: space[4] }}><Notice tone="info">Autorizar ventas necesita el permiso de autorizar ventas. Pedíselo a un administrador.</Notice></View>
  ) : (
    <FlatList {...LISTA_LARGA_PROPS}
      data={visibles}
      keyExtractor={(v) => v.id}
      ListHeaderComponent={encabezado}
      contentContainerStyle={{ padding: space[4], paddingBottom: space[12] + insetInferior }}
      renderItem={renderItem}
      refreshing={q.isRefetching}
      onRefresh={() => { setAviso(null); void q.refetch() }}
      ListEmptyComponent={
        q.isLoading ? <Esqueletos bloques={BANDEJA_CARGANDO} />
          : sinConexion || (q.isError && sinRed && lista.length === 0) ? <EstadoDePantalla tipo="sinConexion" titulo="No pudimos cargar las autorizaciones" accion={{ label: 'Reintentar', onPress: () => void q.refetch() }} />
          : q.isError && !sinRed && !guardado ? <Notice tone="peligro">{mensajeDelServidor(q.error, 'No se pudo cargar la bandeja. Deslizá hacia abajo para reintentar.')}</Notice>
          : (
            <View style={{ gap: space[3] }}>
              <EstadoDePantalla tipo="vacio" titulo="No hay ventas por autorizar." />
              <HayEnOtrosDepositos depositos={enOtros.data ?? []} />
            </View>
          )
      }
    />
  )

  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <TopBar title="Autorizaciones" subtitle="Más antiguas primero" leading={leading} />
      <TwoPane
        list={cuerpo}
        detail={isTabletLandscape && elegida ? detalle(elegida, () => setElegida(null)) : null}
        emptyDetail={<View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: space[6] }}><Text style={secundario}>{sinVentas ? 'Cuando una venta necesite tu autorización, la vas a poder revisar acá.' : 'Elegí una venta para decidir.'}</Text></View>}
      />
      <DecisionSheet
        decision={decidiendo?.decision ?? null}
        ventaId={decidiendo?.venta.id ?? ''}
        cliente={decidiendo?.venta.clienteDisplayName ?? ''}
        // La versión de la bandeja (#884) alcanza para decidir; sin ella, la hoja pide el detalle.
        version={decidiendo?.venta.version}
        fechaPendiente={decidiendo?.venta.fechaPendiente}
        onConflicto={setAviso}
        onClose={() => setDecidiendo(null)}
        onHecho={() => { if (decidiendo?.venta.id === elegida) setElegida(null) }}
      />
    </View>
  )
}
