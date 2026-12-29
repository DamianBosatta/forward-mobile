import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Keyboard, Pressable, ScrollView, Text, View } from 'react-native'
import { ArrowLeft, ScanBarcode } from 'lucide-react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { FlashList } from '@shopify/flash-list'
import { PROPS_TECLADO_LISTA, useRellenoTeclado } from '@/core/ui/fw/useEspacioTeclado'
import { CeldaDeGrilla, paddingDeGrilla, useListaPorColumnas } from '@/core/ui/listaFlash'
import { space, typeScale, useColors } from '@/libs/theme'
import { CampoBuscador, Notice } from '@/core/ui/fw'
import { conexionDeBooleano, type ConexionStockVivo } from '@/core/realtime/stockEnVivo'
import { IndicadorConexionStock } from '@/core/realtime/IndicadorConexionStock'
import { EstadoDeConsulta, esqueletoDeFilas } from '@/core/ui/estados'
import { mensajeDeError } from '@/core/api/errores'
import { FiltroChip } from '@/core/ui/fw/FiltroChip'
import { useResponsive } from '@/libs/useResponsive'
import { useAuthStore } from '@/core/auth/store/auth.store'
import { hasCapability } from '@/core/auth/lib/capabilities'
import { EscanerCodigo } from '@/features/catalogo/components/EscanerCodigo'
import { useCatalogoVenta } from '../hooks/useCatalogoVenta'
import { useCarritoVenta } from '../hooks/useCarritoVenta'
import type { CatalogoStockItem } from '@/libs/api-client'
import { resolverCodigo } from '../lib/escaneo'
import { FILTROS_VACIOS, filtrarCatalogo } from '../lib/filtrosCatalogo'
import { ProductoCatalogoCard } from './ProductoCatalogoCard'
import { CarritoFlotante, CarritoPanel } from './CarritoVenta'
import { FraganciasSheet } from './FraganciasSheet'
import { cantidadDeFragancias } from '../lib/fragancias'
import { columnasDelCatalogo } from '../lib/columnasCatalogo'


interface CatalogoVentaProps {
  onVerVenta: () => void
  /** Lo que el cliente llevó en su último pedido (producto → cantidad); sin él no se ofrece ese filtro. */
  llevo?: Map<string, number> | null
  /** Arrancar con el escáner abierto ("Escanear en la góndola"). */
  escanearAlAbrir?: boolean
  /** Arrancar con "Del último pedido" prendido ("Repetir el último pedido" del paso 1). */
  filtroInicialDelUltimo?: boolean
  /** Señal del stock en vivo (`useStockVivoVenta`): chip "Stock en vivo" / "Sin conexión"; sin ella no hay chip. */
  enVivo?: boolean
  /** Estado de la conexión (`useStockVivoVenta().conexion`): "Conectando…", "Stock en vivo" o "Sin conexión". Manda sobre `enVivo` para el chip. */
  conexion?: ConexionStockVivo
  /** Abre la pantalla de cantidad y oferta del producto ("Agregar" y el chip de edición de la tarjeta). */
  onAbrirOferta: (producto: CatalogoStockItem) => void
  /** El foco entra (true) o sale (false) del buscador: la pantalla lo cruza con el teclado para achicar el encabezado. */
  onBuscando?: (buscando: boolean) => void
  /** Teclado abierto por el buscador: sin la barra del carrito ni la línea de conexión, para que entre una tarjeta. El buscador no se mueve del árbol. */
  compacto?: boolean
}

/**
 * Catálogo rápido (V4 CalleCatalogo / TV3 TabCalleCatalogo). Teléfono: una columna y el carrito flotante.
 * Tablet vertical: dos columnas. Tablet horizontal (≥ 900): grilla de 3 con la venta en curso fija a la derecha.
 * Filtros con lo que ya manda el servidor (oferta, stock) y con el último pedido; escáner de código de barras.
 */
export function CatalogoVenta({ onVerVenta, llevo = null, escanearAlAbrir = false, filtroInicialDelUltimo = false, enVivo, conexion, onAbrirOferta, onBuscando, compacto = false }: CatalogoVentaProps) {
  const c = useColors()
  const teclado = useRellenoTeclado()
  const insets = useSafeAreaInsets()
  const estadoConexion = conexion ?? conexionDeBooleano(enVivo)
  const { formFactor, isTablet, isTabletLandscape } = useResponsive()
  const [busqueda, setBusqueda] = useState('')
  const [filtros, setFiltros] = useState(FILTROS_VACIOS)
  // El último pedido llega después de abrir el catálogo: se prende una sola vez, cuando está.
  const prendido = useRef(false)
  useEffect(() => {
    if (!filtroInicialDelUltimo || !llevo || prendido.current) return
    prendido.current = true
    setFiltros((f) => ({ ...f, delUltimo: true }))
  }, [filtroInicialDelUltimo, llevo])
  const { productos: todos, isLoading, isError, error, reintentar } = useCatalogoVenta(busqueda)
  const { productos: completo } = useCatalogoVenta('')
  const idsDelUltimo = useMemo(() => new Set(llevo?.keys() ?? []), [llevo])
  // Las variantes (productoPadreId) vienen para resolverlas por id al elegir fragancias; no se venden sueltas.
  const productos = useMemo(
    () => filtrarCatalogo(todos, filtros, idsDelUltimo).filter((p) => !p.productoPadreId),
    [todos, filtros, idsDelUltimo],
  )
  const { lineas, agregar } = useCarritoVenta()
  const [fragancias, setFragancias] = useState<string | null>(null)
  const [escaneando, setEscaneando] = useState(escanearAlAbrir)
  const [avisoEscaneo, setAvisoEscaneo] = useState<string | null>(null)
  const verCantidades = hasCapability(useAuthStore((s) => s.user?.permissions), 'CAP_VER_CANTIDADES_STOCK')
  // Ancho real de la lista (después del menú fijo y del panel de la venta): de ahí salen las columnas.
  const [anchoLista, setAnchoLista] = useState<number | null>(null)
  const columnas = columnasDelCatalogo(formFactor, anchoLista)
  const listaRef = useListaPorColumnas<CatalogoStockItem>(columnas)
  // El pie cuenta lo vendible del catálogo: las variantes no se venden sueltas.
  const totalVendible = useMemo(() => completo.filter((p) => !p.productoPadreId).length, [completo])
  const sinFiltros = !filtros.delUltimo && !filtros.conOferta && !filtros.hayStock
  const alternar = (k: keyof typeof filtros) => setFiltros((f) => ({ ...f, [k]: !f[k] }))

  // Las filas quedan estables al sumar y restar: un mapa de líneas por cada cambio del carrito, y callbacks que leen el carrito actual por una ref.
  const lineaPorProducto = useMemo(() => new Map(lineas.map((l) => [l.productoId, l])), [lineas])
  const renderItem = useCallback(({ item }: { item: CatalogoStockItem }) => (
    <CeldaDeGrilla columnas={columnas} espacio={columnas > 1 ? space[3] : 0}>
    <ProductoCatalogoCard
      producto={item}
      linea={lineaPorProducto.get(item.id)}
      cantidad={item.esPadreDeVariantes ? cantidadDeFragancias(lineas, item.id) : lineaPorProducto.get(item.id)?.cantidad ?? 0}
      verCantidades={verCantidades}
      enVivo={enVivo}
      onAbrirOferta={onAbrirOferta}
      onElegirFragancias={setFragancias}
    />
    </CeldaDeGrilla>
  ), [columnas, lineaPorProducto, lineas, verCantidades, enVivo, onAbrirOferta])

  const alLeer = (codigo: string) => {
    setEscaneando(false)
    const r = resolverCodigo(completo, codigo)
    if (!r) {
      setBusqueda(codigo)
      setAvisoEscaneo('No encontramos ese código en el catálogo: probá buscarlo por nombre.')
    } else if (r.tipo === 'fragancias') {
      setAvisoEscaneo(null)
      setFragancias(r.padreId)
    } else {
      agregar(r.producto)
      setAvisoEscaneo(`Sumaste ${r.producto.nombre}.`)
    }
  }

  const lista = (
    <View ref={teclado.ref} onLayout={teclado.onLayout} style={{ flex: 1, backgroundColor: c.bg }}>
      <View testID="catalogo-encabezado" style={compacto
        ? { paddingTop: insets.top, backgroundColor: c.topBar }
        // Teléfono: apretado, como en la maqueta aprobada, para devolverle a la lista lo que ocupa el pie apilado del carrito.
        : { paddingHorizontal: space[3], paddingTop: isTablet ? space[3] : 0, paddingBottom: isTablet ? space[2] : space[1], gap: isTablet ? space[3] : space[2], backgroundColor: c.bg }}>
        <CampoBuscador
          value={busqueda}
          onChangeText={setBusqueda}
          label="Producto, marca o código"
          onFocus={() => onBuscando?.(true)}
          onBlur={() => onBuscando?.(false)}
          placeholder="Producto, marca o código"
          colores={compacto ? { icono: c.onTopBarStrong, texto: c.onTopBarStrong, placeholder: c.onTopBar, cursor: c.brand } : undefined}
          inicio={compacto ? (
            <Pressable accessibilityRole="button" accessibilityLabel="Cerrar búsqueda" onPress={() => Keyboard.dismiss()} android_ripple={{ color: c.surfaceAlt, borderless: true }} style={{ width: 48, height: 48, alignItems: 'center', justifyContent: 'center' }}>
              <ArrowLeft size={22} color={c.onTopBarStrong} />
            </Pressable>
          ) : undefined}
          style={compacto ? { height: 56, paddingLeft: space[1], paddingRight: space[1] } : { height: 48 }}
        >
          <Pressable accessibilityRole="button" accessibilityLabel="Escanear código de barras" onPress={() => setEscaneando(true)} android_ripple={{ color: c.surfaceAlt }} style={{ width: 48, height: 48, alignItems: 'center', justifyContent: 'center' }}>
            <ScanBarcode size={22} color={compacto ? c.onTopBarStrong : c.text} />
          </Pressable>
        </CampoBuscador>
        {compacto ? null : (
          // Solo teléfono: la fila llega hasta el borde derecho y ahí se desvanece (Android), así en una pantalla angosta se ve que hay más filtros.
          // El relleno del final mide lo mismo que el desvanecido: desplazada hasta el final, el último chip queda fuera de él.
          <ScrollView testID="catalogo-filtros" horizontal keyboardShouldPersistTaps="handled" showsHorizontalScrollIndicator={false} fadingEdgeLength={isTablet ? undefined : { start: 0, end: space[8] }} contentContainerStyle={{ gap: space[2], paddingRight: isTablet ? undefined : space[8] }} style={{ flexGrow: 0, marginRight: isTablet ? undefined : -space[3] }}>
            <FiltroChip unaLinea label="Todos" activo={sinFiltros} onPress={() => setFiltros(FILTROS_VACIOS)} />
            {llevo ? <FiltroChip unaLinea label="Del último pedido" activo={filtros.delUltimo} onPress={() => alternar('delUltimo')} /> : null}
            <FiltroChip unaLinea label="Con oferta" activo={filtros.conOferta} onPress={() => alternar('conOferta')} />
            <FiltroChip unaLinea label="Hay stock" activo={filtros.hayStock} onPress={() => alternar('hayStock')} />
          </ScrollView>
        )}
        {compacto ? null : (
          <View testID="catalogo-conteo" style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space[2], marginTop: isTablet ? undefined : -space[1] }}>
            <Text style={{ ...typeScale.secundario, color: c.textSecondary }}>{`Mostrando ${productos.length} de ${Math.max(totalVendible, productos.length)}`}</Text>
            {estadoConexion === undefined ? null : <IndicadorConexionStock estado={estadoConexion} />}
          </View>
        )}
        {avisoEscaneo && !compacto ? <Notice tone="advertencia">{avisoEscaneo}</Notice> : null}
      </View>
      <FlashList
        ref={listaRef}
        testID="catalogo-lista"
        onLayout={(e) => setAnchoLista(Math.round(e.nativeEvent.layout.width))}
        data={productos}
        {...PROPS_TECLADO_LISTA}
        numColumns={columnas}
        keyExtractor={(p) => p.id}
        contentContainerStyle={{ paddingHorizontal: columnas > 1 ? paddingDeGrilla(space[4], columnas, space[3]) : 0, paddingBottom: teclado.relleno + (columnas > 1 ? space[4] : 0) }}
        ListEmptyComponent={
          <EstadoDeConsulta
            cargando={isLoading}
            error={isError ? (error ?? true) : undefined}
            vacio={productos.length === 0}
            esqueleto={esqueletoDeFilas(3)}
            tituloError="No pudimos cargar el catálogo"
            textoError={isError ? mensajeDeError(error, 'No se pudo cargar el catálogo. Revisá la conexión y volvé a intentar.') : undefined}
            tituloVacio="No hay productos que coincidan."
            onReintentar={() => { void reintentar() }}
          />
        }
        renderItem={renderItem}
      />
      {!isTabletLandscape && !compacto && <CarritoFlotante lineas={lineas} onVerVenta={onVerVenta} />}
    </View>
  )

  return (
    <View style={{ flex: 1, flexDirection: 'row' }}>
      {lista}
      {isTabletLandscape && <CarritoPanel lineas={lineas} onVerVenta={onVerVenta} />}
      <FraganciasSheet padreId={fragancias} onClose={() => setFragancias(null)} llevo={llevo} />
      {escaneando ? <EscanerCodigo visible onClose={() => setEscaneando(false)} onLeido={alLeer} /> : null}
    </View>
  )
}
