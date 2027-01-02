import { useSinConexionSinDatos } from '@/core/network/sinConexion'
import { useMemo, useState } from 'react'
import { useFiltroPersistente } from '@/core/hooks/useFiltroPersistente'
import { useDebouncedValue } from '@/core/hooks/useDebouncedValue'
import { useInfiniteCatalogo, type CatalogoComercialItem } from '@/libs/api-client/catalogo'
import { DIAS_DE_NOVEDADES, novedadesDesde, type ProductoDeTarjeta } from '../lib/presentacion'
import { listaDeLosPrecios, puedeElegirLista } from '../lib/listaDePrecios'

const DEBOUNCE_BUSQUEDA_MS = 300
const TAMANO_PAGINA = 20

/** La ficha del catálogo comercial con la forma que dibuja la tarjeta. Una línea se reconoce por sus fragancias. */
export function aTarjeta(item: CatalogoComercialItem): ProductoDeTarjeta {
  const fragancias = item.fragancias?.length ?? 0
  return {
    id: item.productoId,
    nombre: item.nombre,
    codigoPropio: item.codigoPropio,
    marca: item.marca,
    precioVenta: item.precioVenta,
    imageUrl: item.imageUrl,
    esPadreDeVariantes: fragancias > 0,
    cantidadFragancias: fragancias > 0 ? fragancias : undefined,
    novedad: item.novedad,
    precioAnterior: item.precioAnterior,
    variacionPorcentaje: item.variacionPorcentaje,
  }
}

/**
 * Catálogo de consulta: busca por código o nombre EN EL SERVIDOR (GET /catalogo, paginado, MOD_CATALOGO),
 * con el término esperado ~300 ms. Mientras llega la búsqueda nueva se ven los resultados anteriores.
 * El chip de stock sale del `disponible` que ya manda cada ficha (el servidor descuenta lo reservado, en el
 * alcance de depósitos del usuario): no hay un pedido aparte a Stock, que un vendedor sin ese módulo no puede hacer.
 * Pide las novedades de los últimos 30 días: el color de cada tarjeta (nuevo, precio nuevo, sin stock) viene del servidor.
 */
export function useCatalogoConsulta() {
  const [busqueda, setBusqueda] = useFiltroPersistente('catalogo.busqueda', '')
  const [soloConOferta, setSoloConOferta] = useFiltroPersistente('catalogo.soloConOferta', false)
  const [categoriaId, setCategoriaId] = useFiltroPersistente<string | undefined>('catalogo.categoriaId', undefined)
  const termino = useDebouncedValue(busqueda.trim(), DEBOUNCE_BUSQUEDA_MS)
  // Fijo al montar: si cambiara en cada render, la clave de la consulta también.
  const [desde] = useState(() => novedadesDesde(DIAS_DE_NOVEDADES))

  const query = useInfiniteCatalogo(
    { search: termino || undefined, pageSize: TAMANO_PAGINA, conOferta: soloConOferta || undefined, categoriaId, novedadesDesde: desde, ordenarPor: 'Marca' },
    { mantenerAnterior: true },
  )

  const items = useMemo(() => query.data?.pages.flatMap((p) => p?.items ?? []) ?? [], [query.data])
  const productos = useMemo(() => items.map(aTarjeta), [items])
  const disponible = useMemo(() => new Map(items.map((i) => [i.productoId, i.disponible] as const)), [items])
  const totalCount = query.data?.pages[0]?.totalCount
  // Para el PDF: si se puede elegir la lista de precios o cuál se aplica (la regla de la web, sobre los ítems).
  const lista = useMemo(() => ({ puedeElegir: puedeElegirLista(items), fija: listaDeLosPrecios(items) }), [items])

  // The previous search's empty result says nothing about the new one: offline that is "no signal", not "no matches".
  const sinConexion = useSinConexionSinDatos({ data: query.isPlaceholderData && items.length === 0 ? undefined : query.data, fetchStatus: query.fetchStatus })

  return {
    sinConexion,
    busqueda,
    setBusqueda,
    soloConOferta,
    setSoloConOferta,
    categoriaId,
    setCategoriaId,
    productos,
    totalCount,
    disponible,
    /** Si quien mira puede elegir la lista de precios del PDF. */
    puedeElegirLista: lista.puedeElegir,
    /** La lista con la que salen los precios para quien no elige; `null` = precio base. */
    listaFija: lista.fija,
    isLoading: query.isLoading,
    isError: query.isError,
    error: query.error,
    /** Cuándo llegó lo que se muestra (0 = nunca): para "sin conexión" con lo guardado. */
    dataUpdatedAt: query.dataUpdatedAt,
    refetch: query.refetch,
    cargarMas: () => {
      if (query.hasNextPage && !query.isFetchingNextPage) query.fetchNextPage()
    },
    isFetchingNextPage: query.isFetchingNextPage,
  }
}
