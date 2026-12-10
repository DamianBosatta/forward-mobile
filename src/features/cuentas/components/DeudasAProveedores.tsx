import React, { memo, useCallback, useMemo } from 'react'
import { FlashList } from '@shopify/flash-list'
import { Pressable, RefreshControl, Text, View } from 'react-native'
import { importe, radii, space, typeScale, useColors } from '@/libs/theme'
import { Notice, formatImporte, useInsetInferior } from '@/core/ui/fw'
import { HeroSaldo } from '@/features/clientes/components/SaldoDelCliente'
import { Esqueletos } from '@/features/clientes/components/Esqueletos'
import { AvisoGuardado } from '@/core/ui/fw/AvisoGuardado'
import { EstadoDePantalla } from '@/core/ui/fw/EstadoDePantalla'
import { ErrorDeConsulta } from '@/core/ui/estados'
import { conservaLoGuardado } from '@/core/api/errores'
import { useSinConexionSinDatos } from '@/core/network/sinConexion'
import { mensajeDelServidor } from '@/features/compras/lib/mensaje-error'
import { useDeudasProveedores, type DeudaProveedor } from '../api/queries'
import { chipAntiguedadDeuda } from '../lib/antiguedadDeuda'
import { ChipAntiguedadDeuda } from './ChipAntiguedadDeuda'
import { usePuedeCobrar } from '../lib/permiso'

/** Esqueleto del hero "Debés" y de una fila (frame 7). */
const DEBO_CARGANDO = [{ alto: 96, radio: radii.tarjetaGrande, testID: 'esqueleto-hero' }, { alto: 76 }]

/**
 * Lado "Debo" de Cuentas (lámina cuentas-lista; propuesta "Finanzas como venta", frames 6 y 7): lo que se le debe a
 * cada proveedor, con el total del servidor en un hero arriba y un proveedor por fila dentro de una tarjeta.
 * La app no abre la cuenta de un proveedor; con permiso para pagar (MOD_PAGOS crear y leer, la regla del cobro), cada
 * fila lleva "Pagar", que abre el pago a ese proveedor (`onPagar`). Pedirla solo con MOD_PAGOS:Read.
 */
export function DeudasAProveedores({ onPagar }: { onPagar?: (socioId: string) => void }) {
  const insetInferior = useInsetInferior()
  const c = useColors()
  const q = useDeudasProveedores(true)
  const pagar = usePuedeCobrar() ? onPagar : undefined
  const paginas = q.data?.pages
  const filas = useMemo(() => (paginas ?? []).flatMap(p => p?.pagina?.items ?? []), [paginas])
  const ultimoIndice = filas.length - 1
  const renderDeuda = useCallback(({ item, index }: { item: DeudaProveedor; index: number }) => (
    <FilaDeDeuda deuda={item} primera={index === 0} ultima={index === ultimoIndice} onPagar={pagar} />
  ), [ultimoIndice, pagar])
  const total = q.data?.pages?.[0]?.deudaTotal
  const guardado = conservaLoGuardado(q.error, filas.length > 0)
  // Sin red y sin nada guardado, la consulta queda en pausa (sin error): eso es "sin conexión", no "no le debés a nadie".
  const pausada = useSinConexionSinDatos(q)

  return (
    <View style={{ flex: 1 }}>
      {total !== undefined ? (
        <View style={{ paddingHorizontal: space[4], paddingTop: space[3] }}>
          <HeroSaldo titulo="Debés" saldo={total} vencido={null} tope={null} disponible={null} accessibilityLabel={`Debés: ${formatImporte(total)}`} />
        </View>
      ) : null}
      {q.error && filas.length > 0 ? (
        <View style={{ padding: space[4] }}>
          {guardado ? (
            <AvisoGuardado guardadoA={q.dataUpdatedAt || undefined} />
          ) : (
            <Notice tone="peligro">{mensajeDelServidor(q.error, 'No se pudieron cargar las deudas con proveedores.')}</Notice>
          )}
        </View>
      ) : null}
      <FlashList
        data={filas}
        keyExtractor={item => item.socioId}
        renderItem={renderDeuda}
        contentContainerStyle={{ paddingTop: space[3], paddingBottom: space[6] + insetInferior }}
        onEndReached={() => { if (q.hasNextPage && !q.isFetchingNextPage) void q.fetchNextPage() }}
        onEndReachedThreshold={0.5}
        refreshControl={<RefreshControl refreshing={q.isRefetching} onRefresh={() => { void q.refetch() }} tintColor={c.brandInk} />}
        ListEmptyComponent={
          q.isLoading ? (
            <View style={{ paddingHorizontal: space[4] }}>
              <Esqueletos bloques={DEBO_CARGANDO} />
            </View>
          ) : q.error || pausada ? (
            <ErrorDeConsulta error={q.error} sinConexion={pausada} titulo="No pudimos cargar las deudas" texto={mensajeDelServidor(q.error, 'No se pudieron cargar las deudas con proveedores.')} onReintentar={() => void q.refetch()} />
          ) : (
            <EstadoDePantalla tipo="vacio" titulo="No le debés a ningún proveedor." />
          )
        }
      />
    </View>
  )
}

/**
 * Un proveedor por fila (frame 6): razón social, chip de antigüedad y el monto a la derecha. Sin flecha (no abre una
 * cuenta); con `onPagar`, un botón "Pagar" de 44 pt debajo, fuera del bloque que se lee de corrido.
 */
const FilaDeDeuda = memo(function FilaDeDeuda({ deuda, primera, ultima, onPagar }: { deuda: DeudaProveedor; primera: boolean; ultima: boolean; onPagar?: (socioId: string) => void }) {
  const c = useColors()
  const monto = formatImporte(deuda.saldoDeuda, { moneda: deuda.moneda })
  const antiguedad = chipAntiguedadDeuda(deuda.diasDeudaMasVieja)?.texto
  return (
    <View
      style={{
        minHeight: 64,
        marginHorizontal: space[4],
        paddingVertical: space[3],
        paddingHorizontal: space[4],
        gap: space[2],
        backgroundColor: c.surface,
        marginBottom: ultima ? 0 : space[2],
        borderRadius: radii.fila,
      }}
    >
      <View accessible accessibilityLabel={`${deuda.razonSocial}, le debés ${monto}${antiguedad ? `, ${antiguedad}` : ''}`} style={{ gap: space[2] }}>
        <Text numberOfLines={2} style={{ ...typeScale.cuerpoDestacado, color: c.text }}>{deuda.razonSocial}</Text>
        <View style={{ flexDirection: 'row', alignItems: 'flex-end', flexWrap: 'wrap', rowGap: space[1], columnGap: space[2] }}>
          <ChipAntiguedadDeuda dias={deuda.diasDeudaMasVieja} />
          <Text style={[typeScale.cuerpoDestacado, importe, { color: c.text, marginLeft: 'auto' }]}>{monto}</Text>
        </View>
      </View>
      {onPagar ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Pagar a ${deuda.razonSocial}`}
          onPress={() => onPagar(deuda.socioId)}
          android_ripple={{ color: c.border }}
          style={{ alignSelf: 'flex-start', minHeight: 44, minWidth: 88, justifyContent: 'center', alignItems: 'center', paddingHorizontal: space[4], borderRadius: radii.pastilla, backgroundColor: c.surface2 }}
        >
          <Text style={{ ...typeScale.cuerpoDestacado, color: c.brandInk }}>Pagar</Text>
        </Pressable>
      ) : null}
    </View>
  )
})
