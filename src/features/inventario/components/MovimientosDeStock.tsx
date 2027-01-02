import { FlashList } from '@shopify/flash-list'
import { separadorDeFilas } from '@/core/ui/listaFlash'
import React, { memo, useCallback, useMemo } from 'react'
import { ActivityIndicator, Modal, Pressable, Text, View } from 'react-native'
import { router } from 'expo-router'
import { ChevronRight } from 'lucide-react-native'
import { radii, space, typeScale, useColors } from '@/libs/theme'
import { conservaLoGuardado } from '@/core/api/errores'
import { puedeAbrirPantalla } from '@/core/auth/rutasDeLaApp'
import { useAuthStore } from '@/core/auth/store/auth.store'
import { permisosDesde } from '@/core/auth/lib/permisos'
import { OtraVentana, StatusChip, TopBar, useInsetInferior } from '@/core/ui/fw'
import { Esqueletos } from '@/core/ui/estados/Esqueletos'
import { ErrorDeConsulta, esqueletoDeFilas } from '@/core/ui/estados'
import { AvisoGuardado } from '@/core/ui/fw/AvisoGuardado'
import { EstadoDePantalla } from '@/core/ui/fw/EstadoDePantalla'
import { formatToLocalTime } from '@/core/utils/fecha'
import type { MovimientoStockHistorialDto } from '@/libs/api-client/types'
import { useMovimientosDeStock } from '../hooks/useConsultasDeStock'
import { cantidadConSigno, estadoDeMovimiento } from '../lib/stock-presentacion'
import { enPausaSinDatos } from '@/core/network/sinConexion'

/** El documento del que salió el movimiento: solo la venta y la compra se abren (como la web, `CeldaOrigen`). */
type Documento = 'Venta' | 'Compra'
const RUTA_DE: Record<Documento, '/(tabs)/ventas/[id]' | '/(tabs)/compras/[id]'> = { Venta: '/(tabs)/ventas/[id]', Compra: '/(tabs)/compras/[id]' }
const esDocumento = (t?: string | null): t is Documento => t === 'Venta' || t === 'Compra'
/** Un ajuste o una rotura que no salió de ningún documento (ni venta, compra ni transferencia). */
const esAjusteSinDocumento = (m: MovimientoStockHistorialDto) =>
  !m.origenTipo && !m.transferenciaId && !m.otroDepositoNombre && (m.tipoLabel === 'Ajuste' || m.tipoLabel === 'Rotura')

/** Fila memoizada: no se vuelve a pintar mientras el movimiento no cambie. */
const Movimiento = memo(function Movimiento({ m, puede, onAbrir }: { m: MovimientoStockHistorialDto; puede: Record<Documento, boolean>; onAbrir: (documento: Documento, id: string) => void }) {
  const c = useColors()
  const color = m.cantidad > 0 ? c.chip.entregado.text : m.cantidad < 0 ? c.chip.anulado.text : c.text
  const documento = esDocumento(m.origenTipo) && m.origenNumero ? m.origenTipo : null
  const textoOrigen = documento ? `${m.tipoLabel} · ${documento} ${m.origenNumero}` : null
  return (
    <View style={{ gap: space[1], padding: space[3], borderRadius: radii.tarjeta, backgroundColor: c.surface }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space[2] }}>
        <StatusChip estado={estadoDeMovimiento(m.tipoLabel, m.cantidad)} label={m.tipoLabel} />
        <Text style={[typeScale.secundario, { flex: 1, color: c.textSecondary }]}>{formatToLocalTime(m.fecha)}</Text>
        <Text style={[typeScale.cuerpoDestacado, { color, fontVariant: ['tabular-nums'] }]}>{cantidadConSigno(m.cantidad)}</Text>
      </View>
      {textoOrigen && documento && puede[documento] && m.referenciaId ? (
        <Pressable
          accessibilityRole="link"
          accessibilityLabel={`${textoOrigen}. Abrir ${documento === 'Venta' ? 'la venta' : 'la compra'}`}
          android_ripple={{ color: c.surfaceAlt }}
          onPress={() => onAbrir(documento, m.referenciaId as string)}
          style={{ minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: space[1], overflow: 'hidden' }}
        >
          <Text style={[typeScale.cuerpoDestacado, { flexShrink: 1, color: c.brandInk }]}>{textoOrigen}</Text>
          <ChevronRight size={16} color={c.brandInk} />
        </Pressable>
      ) : textoOrigen ? (
        <Text style={[typeScale.secundario, { color: c.textSecondary }]}>{textoOrigen}</Text>
      ) : esAjusteSinDocumento(m) ? (
        <Text style={[typeScale.secundario, { color: c.textSecondary }]}>Ajuste manual — sin documento</Text>
      ) : null}
      {m.observacion ? <Text numberOfLines={2} style={[typeScale.secundario, { color: c.textSecondary }]}>{m.observacion}</Text> : null}
      <Text style={[typeScale.secundario, { color: c.textSecondary }]}>{m.usuarioNombre}</Text>
    </View>
  )
})

interface Props {
  visible: boolean
  onCerrar: () => void
  productoId: string
  producto: string
}

/**
 * Movimientos de un producto (web StockMovimientosPanel): tipo con su color, fecha y hora, cantidad con signo,
 * observación y quién. Usa el endpoint de la web (GET /Stocks/movimientos), de a 20. Cerrado no consulta. Sin el
 * enlace al historial completo de la web.
 */
const SEPARADOR = separadorDeFilas(space[2])

export function MovimientosDeStock({ visible, onCerrar, productoId, producto }: Props) {
  const c = useColors()
  const insetInferior = useInsetInferior()
  const q = useMovimientosDeStock(productoId, visible)
  const paginas = q.data?.pages
  const movimientos = useMemo(() => paginas?.flatMap((p) => p?.items ?? []) ?? [], [paginas])
  const guardado = conservaLoGuardado(q.error, !!q.data)
  const puedeVentas = useAuthStore((st) => puedeAbrirPantalla(permisosDesde(st.user?.permissions), '/ventas/x'))
  const puedeCompras = useAuthStore((st) => puedeAbrirPantalla(permisosDesde(st.user?.permissions), '/compras/x'))
  const puede = useMemo(() => ({ Venta: puedeVentas, Compra: puedeCompras }), [puedeVentas, puedeCompras])
  // Las ventas y compras viven fuera de este modal: se cierra y se navega (con `router`, sin hook: el modal no necesita el contexto).
  const abrir = useCallback((documento: Documento, id: string) => {
    onCerrar()
    router.push({ pathname: RUTA_DE[documento], params: { id } } as never)
  }, [onCerrar])
  const renderMovimiento = useCallback(({ item }: { item: MovimientoStockHistorialDto }) => <Movimiento m={item} puede={puede} onAbrir={abrir} />, [puede, abrir])

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onCerrar} statusBarTranslucent navigationBarTranslucent>
      <View style={{ flex: 1, backgroundColor: c.bg }}>
        <TopBar title="Movimientos" subtitle={producto} leading={{ kind: 'atras', onPress: onCerrar }} />
        {q.isLoading ? (
          <View style={{ padding: space[4] }}><Esqueletos bloques={esqueletoDeFilas(5, 64)} /></View>
        ) : (q.isError && !guardado) || enPausaSinDatos(q) ? (
          <ErrorDeConsulta error={q.error} sinConexion={q.fetchStatus === 'paused'} titulo="No pudimos cargar el historial" onReintentar={() => { void q.refetch() }} />
        ) : (
          <FlashList
            data={movimientos}
            keyExtractor={(m) => m.id}
            renderItem={renderMovimiento}
            onEndReached={() => {
              if (q.hasNextPage && !q.isFetchingNextPage) q.fetchNextPage()
            }}
            onEndReachedThreshold={0.5}
            contentContainerStyle={{ padding: space[4], paddingBottom: space[12] + insetInferior }}
            ItemSeparatorComponent={SEPARADOR}
            ListHeaderComponent={guardado ? <OtraVentana conBarra><View style={{ paddingBottom: space[3] }}><AvisoGuardado guardadoA={q.dataUpdatedAt} /></View></OtraVentana> : undefined}
            ListEmptyComponent={<EstadoDePantalla tipo="vacio" titulo="Todavía no hay movimientos de este producto." />}
            ListFooterComponent={q.isFetchingNextPage ? <View style={{ paddingTop: space[2] }}><ActivityIndicator color={c.brandInk} /></View> : undefined}
          />
        )}
      </View>
    </Modal>
  )
}
