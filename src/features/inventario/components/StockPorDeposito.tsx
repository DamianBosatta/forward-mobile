import { FlashList } from '@shopify/flash-list'
import { separadorDeFilas } from '@/core/ui/listaFlash'
import React, { memo, useCallback, useMemo } from 'react'
import { ActivityIndicator, ScrollView, View } from 'react-native'
import { useFocusEffect } from 'expo-router/react-navigation'
import { radii, space, useColors } from '@/libs/theme'
import { Notice, useInsetInferior } from '@/core/ui/fw'
import { FiltroChip } from '@/core/ui/fw/FiltroChip'
import { AvisoGuardado } from '@/core/ui/fw/AvisoGuardado'
import { EstadoDePantalla } from '@/core/ui/fw/EstadoDePantalla'
import { ErrorDeConsulta } from '@/core/ui/estados'
import { conservaLoGuardado } from '@/core/api/errores'
import type { StockItem } from '@/libs/api-client/types'
import { useAuthStore } from '@/core/auth/store/auth.store'
import { hasCapability } from '@/core/auth/lib/capabilities'
import { useProductosDeStockConsulta } from '../hooks/useProductosDeStockConsulta'
import { TODOS_LOS_DEPOSITOS, useStockPorDeposito } from '../hooks/useStockPorDeposito'
import { textoVacio } from '../lib/stock-presentacion'
import { BotonFragancias, CabeceraDeTabla, FilaDeTabla, TarjetaDeLinea, TarjetaDeProducto } from './TarjetaDeStock'
import { RenglonDeStock, RenglonSinCantidades } from './RenglonDeStock'
import { FraganciasDeLinea } from './FraganciasDeLinea'
import { BotonFiltros, HojaDeFiltros, SelectorDeVista } from './FiltrosDeStock'
import { TotalesDeStock, type VistaDeStock } from './TotalesDeStock'
import { DetalleDeStock } from './DetalleDeStock'

/** Un renglón de la grilla: N tarjetas, o el panel de fragancias de una línea desplegada a todo el ancho. */
type Bloque<T> = { tipo: 'fila'; key: string; items: T[] } | { tipo: 'fragancias'; key: string; linea: T }

/** Arma los renglones de la grilla; debajo del renglón de cada línea desplegada va su panel (web LineaAromaCards). */
function enBloques<T extends { id: string }>(items: T[], columnas: number, desplegada: (i: T) => boolean = () => false): Bloque<T>[] {
  const bloques: Bloque<T>[] = []
  for (let i = 0; i < items.length; i += columnas) {
    const fila = items.slice(i, i + columnas)
    bloques.push({ tipo: 'fila', key: `fila-${fila[0].id}`, items: fila })
    for (const l of fila.filter(desplegada)) bloques.push({ tipo: 'fragancias', key: `fragancias-${l.id}`, linea: l })
  }
  return bloques
}

/** Lugar vacío que completa el último renglón para que las tarjetas no se estiren. */
const SEPARADOR = separadorDeFilas(space[2])
const Hueco = () => <View style={{ flex: 1 }} />

/** Cargando (web InventarioGrid): esqueletos de tarjeta. */
function Esqueletos({ columnas }: { columnas: number }) {
  const c = useColors()
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space[2], padding: space[4] }}>
      {Array.from({ length: 4 }).map((_, i) => (
        <View key={i} testID="esqueleto-tarjeta" style={{ width: `${Math.floor(100 / columnas) - 3}%`, height: 200, borderRadius: radii.tarjetaGrande, backgroundColor: c.surfaceAlt }} />
      ))}
    </View>
  )
}

type ProductoSinCantidades = ReturnType<typeof useProductosDeStockConsulta>['productos'][number]

/** Renglón memoizado de la grilla sin cantidades: no se vuelve a pintar mientras su bloque y el stock no cambien. */
const BloqueSinCantidades = memo(function BloqueSinCantidades({ b, disponible, columnas }: {
  b: Bloque<ProductoSinCantidades>
  disponible: ReturnType<typeof useProductosDeStockConsulta>['disponible']
  columnas: number
}) {
  if (b.tipo !== 'fila') return null
  return (
    <View style={{ flexDirection: 'row', gap: space[2] }}>
      {b.items.map((p) => (
        <View key={p.id} style={{ flex: 1, minWidth: 0 }}>
          <RenglonSinCantidades nombre={p.nombre} marca={p.marca} codigo={p.codigoPropio ?? ''} imageUrl={p.imageUrl} hayStock={disponible.get(p.id)} />
        </View>
      ))}
      {Array.from({ length: columnas - b.items.length }).map((_, i) => <Hueco key={i} />)}
    </View>
  )
})

/** Sin CAP_VER_CANTIDADES_STOCK (lámina 7): el catálogo de hoy, en tarjetas con solo "Hay stock / Sin stock" del servidor. */
function StockSinCantidades({ busqueda, columnas }: { busqueda: string; columnas: number }) {
  const insetInferior = useInsetInferior()
  const c = useColors()
  const cat = useProductosDeStockConsulta()
  const { setBusqueda } = cat
  // La búsqueda de esta vista vive en la pantalla; el hook la espera ~300 ms como en el catálogo.
  React.useEffect(() => { setBusqueda(busqueda) }, [busqueda, setBusqueda])
  const bloques = useMemo(() => enBloques(cat.productos, columnas), [cat.productos, columnas])
  type ProductoDeStock = (typeof cat.productos)[number]
  const renderBloque = useCallback(({ item: b }: { item: Bloque<ProductoDeStock> }) => (
    <BloqueSinCantidades b={b} disponible={cat.disponible} columnas={columnas} />
  ), [cat.disponible, columnas])
  if (cat.isLoading) return <Esqueletos columnas={columnas} />
  const guardado = conservaLoGuardado(cat.error, cat.productos.length > 0)
  if ((cat.isError && !guardado) || cat.sinConexion) {
    return <ErrorDeConsulta error={cat.error} sinConexion={cat.sinConexion} titulo="No pudimos cargar el stock" guardadoA={cat.dataUpdatedAt || undefined} onReintentar={() => { void cat.refetch() }} />
  }
  return (
    <FlashList
      data={bloques}
      keyExtractor={(b) => b.key}
      onEndReached={cat.cargarMas}
      onEndReachedThreshold={0.5}
      contentContainerStyle={{ padding: space[4], paddingBottom: space[12] + insetInferior }}
      ItemSeparatorComponent={SEPARADOR}
      ListHeaderComponent={
        <View style={{ gap: space[2], paddingBottom: space[2] }}>
          {guardado ? <AvisoGuardado guardadoA={cat.dataUpdatedAt} /> : null}
          <Notice tone="info">Tu perfil no ve cantidades: se muestra solo si hay o no hay stock.</Notice>
        </View>
      }
      ListEmptyComponent={<EstadoDePantalla tipo="vacio" titulo="No hay productos que coincidan con la búsqueda." />}
      renderItem={renderBloque}
    />
  )
}

/** Una tarjeta, fila o línea del stock con cantidades. */
function PiezaDeStock({ f, lista, tablet, conDeposito, desplegadas, onAlternar, onDetalle }: {
  f: StockItem
  lista: boolean
  tablet: boolean
  conDeposito: boolean
  desplegadas: ReadonlySet<string>
  onAlternar: (id: string) => void
  onDetalle: (item: StockItem) => void
}) {
  const linea = f.esPadreDeVariantes ? { abierta: desplegadas.has(f.id), onAlternar: () => onAlternar(f.id) } : undefined
  if (lista && tablet) return <FilaDeTabla item={f} onPress={onDetalle} conDeposito={conDeposito} linea={linea} />
  if (lista) {
    // Teléfono (maqueta aprobada): el renglón de Ventas sin precio; una línea con fragancias suma su botón debajo.
    return (
      <View>
        <RenglonDeStock item={f} onPress={onDetalle} conDeposito={conDeposito} />
        {linea ? <BotonFragancias abierta={linea.abierta} onPress={linea.onAlternar} /> : null}
      </View>
    )
  }
  return linea ? (
    <TarjetaDeLinea item={f} onPress={onDetalle} abierta={linea.abierta} onAlternar={linea.onAlternar} />
  ) : (
    <TarjetaDeProducto item={f} onPress={onDetalle} />
  )
}

/** Renglón memoizado de la grilla con cantidades: no se vuelve a pintar mientras su bloque y las props no cambien. */
const BloqueConCantidades = memo(function BloqueConCantidades({ b, lista, tablet, columnas, conDeposito, desplegadas, onAlternar, onDetalle }: {
  b: Bloque<StockItem>
  lista: boolean
  tablet: boolean
  columnas: number
  conDeposito: boolean
  desplegadas: ReadonlySet<string>
  onAlternar: (id: string) => void
  onDetalle: (item: StockItem) => void
}) {
  if (b.tipo === 'fragancias') return <FraganciasDeLinea linea={b.linea} onAbrirDetalle={onDetalle} />
  return (
    <View style={{ flexDirection: 'row', gap: space[2] }}>
      {b.items.map((f) => (
        <View key={f.id} style={{ flex: 1, minWidth: 0 }}>
          <PiezaDeStock f={f} lista={lista} tablet={tablet} conDeposito={conDeposito} desplegadas={desplegadas} onAlternar={onAlternar} onDetalle={onDetalle} />
        </View>
      ))}
      {Array.from({ length: columnas - b.items.length }).map((_, i) => <Hueco key={i} />)}
    </View>
  )
})

function StockConCantidades({ busqueda, tablet, pedirNegativos }: { busqueda: string; tablet: boolean; pedirNegativos: boolean }) {
  const insetInferior = useInsetInferior()
  const c = useColors()
  const veCostos = hasCapability(useAuthStore((st) => st.user?.permissions), 'CAP_VER_COSTOS')
  const s = useStockPorDeposito({ conCantidades: true, busqueda, pedirNegativos })
  // La pantalla queda montada: el filtro que puso la fila se saca al salir, para no encontrarlo al volver por el menú.
  const { soltarFila } = s
  useFocusEffect(useCallback(() => soltarFila, [soltarFila]))
  const [vista, setVista] = React.useState<VistaDeStock>(tablet ? 'tarjetas' : 'lista')
  const [hojaFiltros, setHojaFiltros] = React.useState(false)
  const [detalle, setDetalle] = React.useState<StockItem | null>(null)
  const [desplegadas, setDesplegadas] = React.useState<ReadonlySet<string>>(new Set())
  const alternar = useCallback((id: string) =>
    setDesplegadas((prev) => {
      const sig = new Set(prev)
      if (sig.has(id)) sig.delete(id)
      else sig.add(id)
      return sig
    }), [])

  const guardado = conservaLoGuardado(s.error, s.filas.length > 0)
  // En "Todos" hay una fila por producto y depósito: cada una dice de cuál es.
  const conDeposito = s.depositoId === TODOS_LOS_DEPOSITOS
  const lista = vista === 'lista'
  const columnas = lista ? 1 : tablet ? 4 : 2
  const filas = s.filas
  const bloques = useMemo(
    () => enBloques(filas, columnas, (f) => f.esPadreDeVariantes && desplegadas.has(f.id)),
    [filas, columnas, desplegadas],
  )
  const renderBloque = useCallback(({ item: b }: { item: Bloque<StockItem> }) => (
    <BloqueConCantidades b={b} lista={lista} tablet={tablet} columnas={columnas} conDeposito={conDeposito}
      desplegadas={desplegadas} onAlternar={alternar} onDetalle={setDetalle} />
  ), [lista, tablet, columnas, conDeposito, desplegadas, alternar])

  return (
    <View style={{ flex: 1 }}>
      {s.depositos.length > 1 || (s.puedeVerTodos && s.depositos.length > 0) ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: space[2], paddingHorizontal: space[4], paddingTop: space[3] }} style={{ flexGrow: 0, flexShrink: 0 }}>
          {s.puedeVerTodos ? <FiltroChip label="Todos los depósitos" activo={s.depositoId === TODOS_LOS_DEPOSITOS} onPress={() => s.setDeposito(TODOS_LOS_DEPOSITOS)} /> : null}
          {s.depositos.map((d) => (
            <FiltroChip key={d.id} label={d.nombre} activo={d.id === s.depositoId} onPress={() => s.setDeposito(d.id)} />
          ))}
        </ScrollView>
      ) : null}
      <TotalesDeStock resumen={s.resumen} conError={s.resumenConError} guardadoA={s.resumenGuardadoA} avisado={guardado} vista={vista} valorCosto={veCostos ? { depositoId: s.depositoId } : null} contadores={tablet ? undefined : { filtros: s.filtros, onCambiar: s.setFiltros }} />
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space[2], paddingHorizontal: space[4], paddingTop: space[3] }}>
        <BotonFiltros filtros={s.filtros} onPress={() => setHojaFiltros(true)} />
        <SelectorDeVista vista={vista} onCambiar={setVista} />
      </View>
      {s.isLoading ? (
        <Esqueletos columnas={columnas} />
      ) : (s.isError && !guardado) || s.sinConexion ? (
        <ErrorDeConsulta error={s.error} sinConexion={s.sinConexion} titulo="No pudimos cargar el stock" onReintentar={() => void s.refetch()} />
      ) : (
        <FlashList
          data={bloques}
          keyExtractor={(b) => b.key}
          onEndReached={s.cargarMas}
          onEndReachedThreshold={0.5}
          contentContainerStyle={{ padding: space[4], paddingBottom: space[12] + insetInferior }}
          ItemSeparatorComponent={SEPARADOR}
          ListHeaderComponent={
            guardado || (lista && tablet) ? (
              <View style={{ gap: space[2], paddingBottom: space[2] }}>
                {guardado ? <AvisoGuardado guardadoA={s.dataUpdatedAt || undefined} /> : null}
                {lista && tablet ? <CabeceraDeTabla /> : null}
              </View>
            ) : undefined
          }
          ListEmptyComponent={<EstadoDePantalla tipo="vacio" titulo={textoVacio(s.filtros, busqueda)} />}
          ListFooterComponent={s.isFetchingNextPage ? <View style={{ paddingTop: space[2] }}><ActivityIndicator color={c.brandInk} /></View> : undefined}
          renderItem={renderBloque}
        />
      )}
      <HojaDeFiltros visible={hojaFiltros} onCerrar={() => setHojaFiltros(false)} resumen={s.resumen} filtros={s.filtros} onCambiar={s.setFiltros} veNegativos={s.puedeFiltrarNegativos} />
      <DetalleDeStock item={detalle} onCerrar={() => setDetalle(null)} veCostos={veCostos} />
    </View>
  )
}

/**
 * Stock, solo ver (S16): la estructura de "Inventario & Stock" de la web. Con CAP_VER_CANTIDADES_STOCK, Tarjetas (de
 * entrada) o Lista, totales, filtros, líneas con sus fragancias, detalle y movimientos; sin ella, solo "Hay stock /
 * Sin stock". Ninguna acción cambia datos. La capacidad decide acá, no el rol (X3).
 */
export function StockPorDeposito({ busqueda, tablet, pedirNegativos = false }: { busqueda: string; tablet: boolean; pedirNegativos?: boolean }) {
  const veCantidades = hasCapability(useAuthStore((s) => s.user?.permissions), 'CAP_VER_CANTIDADES_STOCK')
  return veCantidades ? <StockConCantidades busqueda={busqueda} tablet={tablet} pedirNegativos={pedirNegativos} /> : <StockSinCantidades busqueda={busqueda} columnas={tablet ? 2 : 1} />
}
