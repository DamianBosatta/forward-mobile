import React, { memo, useCallback } from 'react'
import { Alert, FlatList, RefreshControl, Text, View } from 'react-native'
import { importe as cifras, radii, space, typeScale, useColors } from '@/libs/theme'
import { LISTA_LARGA_PROPS } from '@/core/ui/listaLargaProps'
import { Button, Notice, useInsetInferior } from '@/core/ui/fw'
import { PressableFx } from '@/core/ui/fw/PressableFx'
import { EstadoDePantalla } from '@/core/ui/fw/EstadoDePantalla'
import { Esqueletos, FILAS_CARGANDO } from '@/features/clientes/components/Esqueletos'
import { useDescartarBorradorVenta, type BorradorVenta } from '@/libs/api-client/ventas'
import { horaDe, tituloDelDia } from '../lib/agruparPorDia'
import { identidadDeBorrador } from '../lib/borradorCliente'

/**
 * La confirmación de descartar, con el texto de la web (`ConfirmarDescartarBorradorDialog`): un borrador puede
 * tener muchas líneas cargadas y un toque no alcanza para perderlo.
 */
export function textoDescartarBorrador(b: Pick<BorradorVenta, 'clienteNombre' | 'cantidadLineas'>): string {
  const lineas = b.cantidadLineas === 1 ? '1 línea' : `${b.cantidadLineas} líneas`
  return `Se va a descartar la venta en curso con ${b.clienteNombre} (${lineas}). No se puede deshacer.`
}

interface Props {
  borradores: BorradorVenta[]
  cargando: boolean
  error: boolean
  /** El error es que el pedido no llegó al servidor. */
  sinConexion?: boolean
  /** Volver a pedir los borradores (botón Reintentar del error y tirar para refrescar, MR-09). */
  onReintentar?: () => void
  /** La lista se está volviendo a pedir (el giro de tirar para refrescar). */
  refrescando?: boolean
  /** Retomar el borrador en la venta nueva (pregunta el tipo si el servidor no lo guardó). */
  onSeguir: (b: BorradorVenta) => void
}

/** Fila memoizada: no se vuelve a pintar mientras el borrador y los callbacks no cambien. */
const FilaBorrador = memo(function FilaBorrador({ b, onSeguir, onDescartar }: { b: BorradorVenta; onSeguir: (b: BorradorVenta) => void; onDescartar: (b: BorradorVenta) => void }) {
  const c = useColors()
  const secundario = [typeScale.secundario, { color: c.textSecondary }]
  const { titulo, subtitulo, total } = identidadDeBorrador(b)
  const guardado = <Text style={secundario}>{`${b.cantidadLineas} ${b.cantidadLineas === 1 ? 'línea' : 'líneas'} · Guardado ${tituloDelDia(new Date(b.fechaModificacion)).toLowerCase()} ${horaDe(b.fechaModificacion)}`}</Text>
  return (
    <View style={{ borderRadius: radii.tarjetaGrande, backgroundColor: c.surface, padding: space[5], gap: space[3] }}>
      <PressableFx accessibilityRole="button" accessibilityHint="Retomar el borrador" onPress={() => onSeguir(b)} android_ripple={{ color: c.surfaceAlt }} style={{ minHeight: 48, gap: space[1] }}>
        <Text style={[typeScale.cuerpoDestacado, { color: c.text }]}>{titulo}</Text>
        {subtitulo ? <Text style={[typeScale.secundario, { color: c.text }]}>{subtitulo}</Text> : null}
        {/* Sin importe (servidor anterior a forward-system #898) la fila queda como siempre: solo el texto. */}
        {total === null ? guardado : (
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', gap: space[2] }}>
            {guardado}
            <Text style={[typeScale.titulo, cifras, { color: c.text, textAlign: 'right' }]}>{total}</Text>
          </View>
        )}
      </PressableFx>
      <View style={{ flexDirection: 'row', gap: space[3] }}>
        <View style={{ flex: 1 }}><Button label="Descartar" variant="secundario" onPress={() => onDescartar(b)} /></View>
        <View style={{ flex: 1 }}><Button label="Seguir" onPress={() => onSeguir(b)} /></View>
      </View>
    </View>
  )

})

/** Borradores (lámina ResBorradores): las ventas que se empezaron y no se terminaron; seguir o descartar. */
export function ListaBorradores({ borradores, cargando, error, sinConexion = false, refrescando = false, onReintentar, onSeguir }: Props) {
  const insetInferior = useInsetInferior()
  const c = useColors()
  const descartar = useDescartarBorradorVenta()
  const secundario = [typeScale.secundario, { color: c.textSecondary }]

  const pedirDescarte = (b: BorradorVenta) => Alert.alert('¿Descartar este borrador?', textoDescartarBorrador(b), [
    { text: 'Volver', style: 'cancel' },
    { text: 'Descartar', style: 'destructive', onPress: () => descartar.mutate(b.id) },
  ])

  const renderBorrador = useCallback(
    ({ item }: { item: BorradorVenta }) => <FilaBorrador b={item} onSeguir={onSeguir} onDescartar={pedirDescarte} />,
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [onSeguir, descartar.mutate],
  )

  return (
    <FlatList<BorradorVenta> {...LISTA_LARGA_PROPS}
      data={borradores}
      keyExtractor={(b) => b.id}
      refreshControl={onReintentar ? <RefreshControl refreshing={refrescando} onRefresh={onReintentar} tintColor={c.brandInk} /> : undefined}
      contentContainerStyle={{ padding: space[4], paddingBottom: space[4] + insetInferior, gap: space[3] }}
      ListHeaderComponent={<Notice tone="info">Los borradores se guardan solos y se descartan a las 48 h sin cambios. Tocá uno para seguirlo.</Notice>}
      renderItem={renderBorrador}
      ListEmptyComponent={
        cargando ? <Esqueletos bloques={FILAS_CARGANDO} />
          : sinConexion ? (
            <EstadoDePantalla tipo="sinConexion" titulo="No pudimos cargar los borradores" accion={onReintentar ? { label: 'Reintentar', onPress: onReintentar } : undefined} />
          ) : error ? (
            <View style={{ gap: space[2] }}>
              <Notice tone="peligro">No se pudieron cargar los borradores.</Notice>
              {onReintentar ? <Button label="Reintentar" variant="secundario" onPress={onReintentar} /> : null}
            </View>
          )
          : <EstadoDePantalla tipo="vacio" titulo="No tenés borradores." texto="Empezá una venta nueva y, si no la terminás, queda guardada acá." />
      }
    />
  )
}
