import { useQuery, useInfiniteQuery, useMutation, useQueryClient, keepPreviousData } from '@tanstack/react-query'
import { api, API_URL } from '@/core/api/client'
import type { Producto, ProductoDetailDto, PagedResult, CreateProductoRequest, UpdateProductoRequest } from './types'
import type { components } from './generated/schema'
import { invalidarProductosYCatalogo, invalidarStock } from './invalidaciones'

export const productosKeys = {
  all: ['productos'] as const,
  lists: () => [...productosKeys.all, 'list'] as const,
  list: (params: ProductoParams) => [...productosKeys.lists(), params] as const,
  infinite: (params: ProductoParams) => [...productosKeys.all, 'infinite', params] as const,
  detail: (id: string) => [...productosKeys.all, 'detail', id] as const,
}

export interface ProductoParams {
  pageNumber?: number
  pageSize?: number
  search?: string
  soloActivos?: boolean
  /** Buscador de la compra: comunes y fragancias (variantes), sin las líneas. Un servidor anterior lo ignora. */
  soloComprables?: boolean
  // R19: Línea o Familia (trae su subárbol) y solo con oferta vigente. Todavía no están en el schema generado:
  // se tipan con `components` cuando se regenere con el backend de R19; mientras tanto se mandan a mano.
  categoriaId?: string
  conOferta?: boolean
}

// CatalogoStockItem derived from generated OpenAPI schema — do not hand-edit.
export type CatalogoStockItem = components['schemas']['CatalogoStockRealDto']

// ADR-4: per-warehouse stock breakdown inside CatalogoStockItem.almacenes[].
// Additive — existing consumers of CatalogoStockItem are unaffected.
export type AlmacenStockItem = components['schemas']['AlmacenStockDto']

type CatalogoStockPage = components['schemas']['CatalogoStockRealDtoPaginatedResponse']

// El servidor valida PageSize entre 1 y 1000 (PaginationValidationExtensions.MaxPageSize).
const CATALOGO_STOCK_PAGE_SIZE = 1000
// Tope de seguridad: ante un servidor que nunca deje de decir hasNextPage, no se itera sin fin.
const CATALOGO_STOCK_MAX_PAGES = 20

/**
 * El endpoint devuelve PaginatedResponse<CatalogoStockRealDto> (no un arreglo). Los consumidores
 * (buscador local de la venta, inventario) necesitan el catálogo completo, así que se piden
 * páginas de 1000 y se recorre hasNextPage. Costo: una request por cada 1000 productos
 * (hasta 20 páginas = 20 000 productos).
 */
export async function fetchCatalogoStockCompleto(depositoId?: string): Promise<CatalogoStockItem[]> {
  const items: CatalogoStockItem[] = []
  for (let pageNumber = 1; pageNumber <= CATALOGO_STOCK_MAX_PAGES; pageNumber++) {
    const searchParams = new URLSearchParams()
    if (depositoId) searchParams.set('depositoId', depositoId)
    searchParams.set('pageNumber', String(pageNumber))
    searchParams.set('pageSize', String(CATALOGO_STOCK_PAGE_SIZE))
    const page = await api.get<CatalogoStockPage>(`/api/v1/Productos/catalogo-stock?${searchParams}`)
    items.push(...(page?.items ?? []))
    if (!page?.hasNextPage) break
  }
  return items
}

/**
 * Producto por código de barras exacto, para el escáner (fragancias incluidas). El servidor
 * (forward-system #874) devuelve la familia del código y el escaneado es el que lo tiene. Uno viejo
 * ignora `CodigoBarra` y devuelve el catálogo: se siguen las páginas hasta encontrarlo, salvo que
 * `signal` diga que ya no hace falta (otro escaneo, o se cerró la pantalla).
 */
export async function buscarPorCodigoBarra(codigo: string, signal?: AbortSignal): Promise<CatalogoStockItem | null> {
  for (let pageNumber = 1; pageNumber <= CATALOGO_STOCK_MAX_PAGES && !signal?.aborted; pageNumber++) {
    const searchParams = new URLSearchParams({ CodigoBarra: codigo, PageNumber: String(pageNumber), PageSize: String(CATALOGO_STOCK_PAGE_SIZE) })
    const page = await api.get<CatalogoStockPage>(`/api/v1/Productos/catalogo-stock?${searchParams}`)
    const leido = page?.items?.find((p) => p.codigoBarra === codigo)
    if (leido || !page?.hasNextPage) return leido ?? null
  }
  return null
}

export interface CatalogoStockParams {
  search?: string
  pageSize?: number
  soloComprables?: boolean
  /** Sin variantes hijas (el servidor las incluye por defecto): lo que `GET /Productos` listaba. */
  sinVariantes?: boolean
  /** `false`: una búsqueda no trae a las hermanas que no coinciden (el servidor lo toma como `true` por defecto). */
  familiasCompletas?: boolean
  /** Solo lo que está bajo el mínimo (el servidor no devuelve nada sin CAP_VER_CANTIDADES_STOCK). */
  bajoMinimo?: boolean
  /** Solo lo que ese proveedor vende (el servidor no devuelve nada sin permiso de crear compras). */
  compradoAlProveedorId?: string
}

/**
 * Lista paginada del catálogo por depósito (`catalogo-stock`), para pickers con scroll infinito. A diferencia de
 * `GET /Productos` (ABM, sin filtro de depósito), el servidor la recorta al depósito del usuario salvo
 * `CAP_VER_TODOS_LOS_DEPOSITOS`: nunca se manda `depositoId`.
 */
export function useInfiniteCatalogoStock(params: CatalogoStockParams = {}, { mantenerAnterior = false } = {}) {
  return useInfiniteQuery({
    placeholderData: mantenerAnterior ? keepPreviousData : undefined,
    queryKey: [...productosKeys.all, 'catalogoStockInfinito', params],
    queryFn: ({ pageParam = 1 }) => {
      const searchParams = new URLSearchParams()
      searchParams.set('pageNumber', String(pageParam))
      searchParams.set('pageSize', String(params.pageSize ?? 20))
      if (params.search) searchParams.set('searchTerm', params.search)
      if (params.soloComprables) searchParams.set('soloComprables', 'true')
      if (params.sinVariantes) searchParams.set('sinVariantes', 'true')
      if (params.familiasCompletas !== undefined) searchParams.set('familiasCompletas', String(params.familiasCompletas))
      if (params.bajoMinimo) searchParams.set('bajoMinimo', 'true')
      if (params.compradoAlProveedorId) searchParams.set('compradoAlProveedorId', params.compradoAlProveedorId)
      return api.get<CatalogoStockPage>(`/api/v1/Productos/catalogo-stock?${searchParams}`)
    },
    initialPageParam: 1,
    getNextPageParam: (lastPage) => (lastPage?.hasNextPage ? (lastPage.page ?? 1) + 1 : undefined),
    staleTime: 60_000,
  })
}

export function useProducto(id: string) {
  return useQuery({
    queryKey: productosKeys.detail(id),
    queryFn: () => api.get<ProductoDetailDto>(`/api/v1/Productos/${id}`),
    enabled: !!id,
    staleTime: 5 * 60_000,
  })
}

export type VarianteProducto = components['schemas']['VarianteListItemDto']

/**
 * Fragancias (variantes) de una línea. El servidor redacta las cantidades a quien no puede verlas.
 * Con `depositoId`, la disponibilidad (`stockDisponible`, `puedeVenderse`) es la de ese depósito.
 */
export function useVariantesProducto(id: string, enabled = true, depositoId?: string) {
  return useQuery({
    queryKey: [...productosKeys.detail(id), 'variantes', depositoId ?? null] as const,
    queryFn: () => api.get<VarianteProducto[]>(`/api/v1/Productos/${id}/variantes${depositoId ? `?depositoId=${depositoId}` : ''}`),
    enabled: !!id && enabled,
    staleTime: 60_000,
  })
}

/** Forma mínima de un producto dentro de cualquier caché de productos. */
interface ProductoEnCache {
  id?: string
  activo?: boolean
}

/** Las cachés de productos guardan listas, páginas infinitas, envoltorios {data} o el detalle suelto. */
type CacheProductos =
  | ProductoEnCache[]
  | {
      id?: string
      activo?: boolean
      data?: { items?: ProductoEnCache[] }
      items?: ProductoEnCache[]
      pages?: { data?: { items?: ProductoEnCache[] }; items?: ProductoEnCache[] }[]
    }

/**
 * Lista (compacto, con escala de descuentos; el default del servidor), Tarjeta (foto grande y precio) o Informativo
 * (las tarjetas sin ningún precio, con todos los productos activos). El schema generado todavía no trae Informativo
 * (Forward-Api GetCatalogoPdfQuery.cs lo agregó el 2026-11-11): se suma acá hasta regenerarlo.
 */
export type FormatoCatalogoPdf = components['schemas']['FormatoCatalogoPdf'] | 'Informativo'

export interface CatalogoPdfFiltros {
  search?: string
  soloDisponibles?: boolean
  conOferta?: boolean
  categoriaId?: string
  /** Lista de precios pedida. El servidor solo la usa para quien puede elegir lista y no tiene una propia. */
  listaPrecioId?: string
  formato?: FormatoCatalogoPdf
  /** YYYY-MM-DD (día argentino): el PDF marca nuevo, precio nuevo y sin stock desde ese día. */
  novedadesDesde?: string
  /** Escalas de descuento a imprimir (5, 10, 15, 20). Omitido: el servidor imprime 5, 10 y 15. Solo Lista. */
  descuentos?: readonly number[]
  /** Solo el precio de lista, sin columnas de descuento. Gana sobre `descuentos`. */
  sinDescuentos?: boolean
}

/**
 * URL del PDF del catálogo (GET /catalogo/pdf, MOD_CATALOGO), con los mismos parámetros que manda la web
 * (`useCatalogoPdf` de @forward/api-client). El Informativo imprime todos los productos activos sin precios:
 * manda solo el formato, como la web (`pedidoDelPdf`).
 */
export function getCatalogoPdfUrl(filtros: CatalogoPdfFiltros): string {
  const { search, soloDisponibles, conOferta, categoriaId, listaPrecioId, formato, novedadesDesde, descuentos, sinDescuentos } = filtros
  const params = new URLSearchParams()
  if (formato === 'Informativo') {
    params.set('Formato', formato)
  } else {
    if (search?.trim()) params.set('SearchTerm', search.trim())
    if (soloDisponibles) params.set('SoloDisponibles', 'true')
    if (conOferta) params.set('ConOferta', 'true')
    if (categoriaId) params.set('CategoriaId', categoriaId)
    if (listaPrecioId) params.set('ListaPrecioId', listaPrecioId)
    if (formato) params.set('Formato', formato)
    if (novedadesDesde) params.set('NovedadesDesde', novedadesDesde)
    for (const d of descuentos ?? []) params.append('Descuentos', String(d))
    if (sinDescuentos) params.set('SinDescuentos', 'true')
  }
  const query = params.toString()
  return `${API_URL}/api/v1/catalogo/pdf${query ? `?${query}` : ''}`
}
