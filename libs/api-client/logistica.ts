/**
 * logistica.ts — API hooks for the logistics module.
 *
 * Authoritative contract = web packages/api-client/src/picking.ts + logistica.ts
 * (verified against LogisticaController.cs).
 * Only hooks used by the app live here; unused ones were removed (history in git).
 */

import { useQuery, useInfiniteQuery, useMutation, useQueryClient, type NetworkMode, type UseQueryOptions } from '@tanstack/react-query'
import { api, API_URL } from '@/core/api/client'
import type { Vehiculo as VehiculoDto, VentaEmpacada, Chofer, Vehiculo, HojaDeRuta, HojaRutaListItemDto, PagedResult } from './types'
import type { components } from './generated/schema'
import { invalidarLogistica, invalidarPorCambioDeHojaDeRuta, invalidarPorCambioDeVenta } from './invalidaciones'

// ─────────────────────────────────────────────────────────────────────────────
// Query Keys
// ─────────────────────────────────────────────────────────────────────────────

export const logisticaKeys = {
  all: ['logistica'] as const,
  ventasEmpacadas: () => [...logisticaKeys.all, 'ventas-empacadas'] as const,
  choferes: () => [...logisticaKeys.all, 'choferes'] as const,
  vehiculos: () => [...logisticaKeys.all, 'vehiculos'] as const,
  hojasRuta: () => [...logisticaKeys.all, 'hojas-ruta'] as const,
  hojaRuta: (id: string) => [...logisticaKeys.all, 'hojas-ruta', id] as const,
  mediosCobro: () => [...logisticaKeys.all, 'medios-cobro'] as const,
  lineasParada: (hojaDeRutaId: string, paradaId: string) => [...logisticaKeys.all, 'lineas-parada', hojaDeRutaId, paradaId] as const,
}

/** Isolated query-key namespace for the picking board. Keeps picking invalidations
 *  from affecting viajes queries and vice versa. */
export const pickingKeys = {
  all: ['picking', 'board'] as const,
  list: (params: VentasPreparacionParams) => [...pickingKeys.all, params] as const,
  conteos: (params: VentasPreparacionParams) => [...pickingKeys.all, 'conteos', params] as const,
  columna: (params: VentasPreparacionParams, estado: number, tanda: number) => [...pickingKeys.all, 'columna', estado, tanda, params] as const,
}

// ─────────────────────────────────────────────────────────────────────────────
// DTOs (hand-written to match backend — openapi.json predates Batch 1 endpoints)
// ─────────────────────────────────────────────────────────────────────────────

export interface SkippedItem {
  ventaId: string
  reason: string
}

export interface IniciarPreparacionMasivaResult {
  advanced: string[]
  skipped: SkippedItem[]
}

/** Params for useVentasParaPreparacion. Query params use PascalCase to match backend. */
export interface VentasPreparacionParams {
  fechaDesde?: string
  fechaHasta?: string
  metodoEntrega?: number
  ticketId?: string
  vendedorId?: string
  /** Solo quien ve todos los depósitos lo manda; sin él el servidor recorta al depósito del usuario. */
  depositoId?: string
}

/** Query string (PascalCase) compartido por la lista y los conteos del tablero: mismos filtros. */
function preparacionSearchParams(params?: VentasPreparacionParams) {
  const searchParams = new URLSearchParams()
  if (params?.fechaDesde) searchParams.set('FechaDesde', params.fechaDesde)
  if (params?.fechaHasta) searchParams.set('FechaHasta', params.fechaHasta)
  if (params?.metodoEntrega != null) searchParams.set('MetodoEntrega', String(params.metodoEntrega))
  if (params?.ticketId) searchParams.set('TicketId', params.ticketId)
  if (params?.vendedorId) searchParams.set('VendedorId', params.vendedorId)
  if (params?.depositoId) searchParams.set('DepositoId', params.depositoId)
  return searchParams
}

/**
 * VentaPreparacion — matches VentaPreparacionDto in backend.
 * All fields except fechaEntrega are [Required] in the contract (always sent by the backend).
 */
export interface VentaPreparacion {
  id: string
  /** "A00417"; null en ventas viejas sin número. */
  codigoPedido?: string | null
  vendedorNombre: string
  metodoEntregaNombre: string
  /** Bultos de la venta (los arma el empaque). */
  piezasCount: number
  clienteNombre: string
  direccion: string
  fechaEntrega: string | null
  /** EstadoVenta int: 2=Confirmada, 3=EnPreparacion, 4=Empacada */
  estado: number
  /** MetodoEntrega int: 1=LogisticaPropia, 2=RetiroEnLocal. Required: NOT NULL en la BD. */
  metodoEntrega: number
  itemsCount: number
  /** Suma de las cantidades de las líneas, en unidades (9B, prioridad 3). Un servidor anterior no la manda. */
  unidadesCount?: number
  /** Concurrency token (xmin). Used by Empacar for optimistic concurrency. */
  version: number
  /** Hoja de ruta Programada (todavía sin salir) en la que ya está la venta; null si está libre. */
  hojaRutaId?: string | null
  /** Código de esa hoja que arma el servidor (p. ej. "HR-0142"); se muestra tal cual. */
  hojaRutaCodigo?: string | null
}

/** Write payload for create/update. Subset of VehiculoDto without the server-owned id. */
export interface VehiculoCrudPayload {
  patente: string
  modelo: string
  capacidadCargaKg: number
}

/**
 * Read shape for the CRUD list/cards.
 *
 * id/patente/modelo/capacidadCargaKg come from the generated VehiculoDto (now
 * required in the contract). `activo` is hand-written because the backend list
 * endpoint (GET /vehiculos) does NOT return it — it filters to active vehicles
 * server-side, so this field is effectively always true on the wire and is kept
 * only to drive the optional "inactive" UI affordance. Reconciling it away would
 * require a backend response-DTO change, which is out of scope for this refactor.
 */
export interface VehiculoCrudResult extends VehiculoDto {
  activo?: boolean
}

// ─────────────────────────────────────────────────────────────────────────────
// URL Builders (no hooks — consumed by sharePdf)
// ─────────────────────────────────────────────────────────────────────────────

/** GET /api/v1/Logistica/hojas-ruta/{id}/manifiesto-pdf */
export function getManifiestoUrl(id: string): string {
  return `${API_URL}/api/v1/Logistica/hojas-ruta/${id}/manifiesto-pdf`
}

// ─────────────────────────────────────────────────────────────────────────────
// Queries
// ─────────────────────────────────────────────────────────────────────────────

// GET /api/v1/Logistica/hojas-ruta returns the LIST shape (HojaRutaListItemDto with
// cantidadParadas, no detalles) — NOT the detail shape. Typed accordingly so consumers
// read cantidadParadas directly without an `as any` cast.
export function useHojasDeRuta(
  filters?: { choferId?: string, estado?: number, fecha?: string },
  options?: Omit<UseQueryOptions<HojaRutaListItemDto[], Error>, 'queryKey' | 'queryFn'>
) {
  const searchParams = new URLSearchParams()
  if (filters?.choferId) searchParams.set('choferId', filters.choferId)
  if (filters?.estado !== undefined) searchParams.set('estado', String(filters.estado))
  if (filters?.fecha) searchParams.set('fecha', filters.fecha)

  return useQuery({
    queryKey: [...logisticaKeys.hojasRuta(), filters],
    queryFn: ({ signal }) => api.get<HojaRutaListItemDto[]>(`/api/v1/Logistica/hojas-ruta?${searchParams}`, { signal }),
    staleTime: 30_000,
    ...options
  })
}

export function useHojaRuta(id: string) {
  return useQuery({
    queryKey: logisticaKeys.hojaRuta(id),
    queryFn: ({ signal }) => api.get<HojaDeRuta>(`/api/v1/Logistica/hojas-ruta/${id}`, { signal }),
    enabled: !!id
  })
}

/**
 * Fetches ventas for the warehouse picking board filtered by delivery date and method.
 * Results are partitioned client-side into 3 sections by estado (2/3/4) via partitionByEstado.
 *
 * Query params are PascalCase to match backend GetVentasParaPreparacionQuery.cs.
 */
export function useVentasParaPreparacion(params?: VentasPreparacionParams, opciones?: { activa?: boolean; mantenerAlFiltrar?: boolean }) {
  const searchParams = preparacionSearchParams(params)

  return useQuery({
    queryKey: pickingKeys.list(params ?? {}),
    queryFn: ({ signal }) => api.get<VentaPreparacion[]>(`/api/v1/Logistica/ventas-para-preparacion?${searchParams}`, { signal }),
    staleTime: 15_000,
    // `mantenerAlFiltrar`: al cambiar logística o vendedor siguen a la vista los pedidos de antes
    // hasta que llega la respuesta (sin parpadeo). De otro día nunca: se ve la carga.
    placeholderData: (anterior, consulta) => {
      const p = consulta?.queryKey[2] as VentasPreparacionParams | undefined
      return opciones?.mantenerAlFiltrar && p?.fechaDesde === params?.fechaDesde && p?.fechaHasta === params?.fechaHasta ? anterior : undefined
    },
    // `activa: false` (pantalla fuera de foco) pausa el sondeo.
    refetchInterval: opciones?.activa === false ? false : 30_000,
  })
}

/** Pedidos que trae cada tanda de una columna del tablero (el `pageSize` por defecto del servidor). */
export const TAMANO_TANDA_TABLERO = 50

/** Una columna del tablero: lo cargado hasta ahora, su total en el servidor y cómo pedir más. */
export interface ColumnaDelTablero {
  /** Los pedidos de las tandas cargadas, en el orden del servidor. */
  items: VentaPreparacion[]
  /** El tamaño de la columna en el servidor (el de `preparacion/conteos`), no el de lo cargado. */
  total: number
  hayMas: boolean
  cargandoMas: boolean
  verMas: () => void
}

/** Estado de cada columna (EstadoVenta: 2 Confirmada, 3 EnPreparacion, 4 Empacada, 7 NoEntregada), como la web. */
const ESTADO_COLUMNA = { aPreparar: 2, enPreparacion: 3, empacados: 4, noEntregado: 7 } as const

type OpcionesTablero = { activa?: boolean; mantenerAlFiltrar?: boolean }

function useColumnaDelTablero(params: VentasPreparacionParams, estado: number, tanda: number, opciones?: OpcionesTablero) {
  const q = useInfiniteQuery({
    queryKey: pickingKeys.columna(params, estado, tanda),
    initialPageParam: 1,
    queryFn: ({ pageParam, signal }) => {
      const searchParams = preparacionSearchParams(params)
      searchParams.set('estado', String(estado))
      searchParams.set('pageNumber', String(pageParam))
      searchParams.set('pageSize', String(tanda))
      return api.get<PagedResult<VentaPreparacion>>(`/api/v1/Logistica/ventas-para-preparacion/paginado?${searchParams}`, { signal })
    },
    getNextPageParam: (ultima) => (ultima.hasNextPage ? ultima.page + 1 : undefined),
    staleTime: 15_000,
    // Igual que la lista plana: al cambiar logística o vendedor siguen a la vista los pedidos de antes; de otro día, no.
    placeholderData: (anterior, consulta) => {
      const p = consulta?.queryKey[5] as VentasPreparacionParams | undefined
      return opciones?.mantenerAlFiltrar && p?.fechaDesde === params.fechaDesde && p?.fechaHasta === params.fechaHasta ? anterior : undefined
    },
    // `activa: false` (pantalla fuera de foco) pausa el sondeo.
    refetchInterval: opciones?.activa === false ? false : 30_000,
  })
  const paginas = q.data?.pages ?? []
  const columna: ColumnaDelTablero = {
    items: paginas.flatMap((p) => p.items),
    total: paginas.length > 0 ? paginas[paginas.length - 1].totalCount : 0,
    hayMas: q.hasNextPage,
    cargandoMas: q.isFetchingNextPage,
    verMas: () => { if (q.hasNextPage && !q.isFetchingNextPage) void q.fetchNextPage() },
  }
  return { columna, q }
}

/**
 * El tablero de preparación por tandas (QA F505), como `useTableroPreparacion` de la web: cada columna pide su primera
 * tanda a `ventas-para-preparacion/paginado?estado=…` y "ver más" suma la siguiente, en vez de traer todos los pedidos
 * de una vez. Mismos filtros y opciones que `useVentasParaPreparacion`.
 */
export function useTableroPreparacion(params: VentasPreparacionParams = {}, opciones?: OpcionesTablero, tanda = TAMANO_TANDA_TABLERO) {
  const aPreparar = useColumnaDelTablero(params, ESTADO_COLUMNA.aPreparar, tanda, opciones)
  const enPreparacion = useColumnaDelTablero(params, ESTADO_COLUMNA.enPreparacion, tanda, opciones)
  const empacados = useColumnaDelTablero(params, ESTADO_COLUMNA.empacados, tanda, opciones)
  const noEntregado = useColumnaDelTablero(params, ESTADO_COLUMNA.noEntregado, tanda, opciones)
  const todas = [aPreparar.q, enPreparacion.q, empacados.q, noEntregado.q]
  return {
    columnas: { aPreparar: aPreparar.columna, enPreparacion: enPreparacion.columna, empacados: empacados.columna, noEntregado: noEntregado.columna },
    isLoading: todas.some((c) => c.isLoading),
    isError: todas.some((c) => c.isError),
    /** El primer error de las columnas (para distinguir una falla de red). */
    error: todas.find((c) => c.isError)?.error ?? null,
    /** Hay datos de las cuatro columnas. */
    hayDatos: todas.every((c) => !!c.data),
    /** Cuándo llegaron los datos más viejos de las cuatro columnas (0 si falta alguna). */
    dataUpdatedAt: Math.min(...todas.map((c) => c.dataUpdatedAt)),
    refetch: () => Promise.all(todas.map((c) => c.refetch())),
  }
}

/** Cantidad de pedidos de cada columna del tablero (`clave` = nombre del EstadoVenta). */
export type ConteosPreparacion = components['schemas']['ConteosPreparacionDto']

/**
 * Cuenta de cada columna del tablero de preparación en una sola llamada. Mismos filtros y mismo
 * recorte que `useVentasParaPreparacion`; no los recibe el estado (ese filtro es del teléfono).
 */
export function useConteosPreparacion(params?: VentasPreparacionParams, opciones?: { activa?: boolean }) {
  const searchParams = preparacionSearchParams(params)

  return useQuery({
    queryKey: pickingKeys.conteos(params ?? {}),
    queryFn: ({ signal }) => api.get<ConteosPreparacion>(`/api/v1/Logistica/preparacion/conteos?${searchParams}`, { signal }),
    staleTime: 15_000,
    refetchInterval: opciones?.activa === false ? false : 30_000,
  })
}

// ─────────────────────────────────────────────────────────────────────────────
// Mutations — Hoja de Ruta lifecycle
// ─────────────────────────────────────────────────────────────────────────────

/**
 * `networkMode: 'always'` is for whoever has to fail at once without signal (MR-03: the driver's console shows the
 * network error right away instead of a button loading until the signal comes back); without it, the mutation waits
 * for the network like the rest.
 */
export function useIniciarHojaRuta({ networkMode }: { networkMode?: NetworkMode } = {}) {
  const queryClient = useQueryClient()
  return useMutation({
    networkMode,
    mutationFn: (id: string) => api.post<string>(`/api/v1/Logistica/hojas-ruta/${id}/iniciar`),
    onSuccess: () => invalidarPorCambioDeHojaDeRuta(queryClient),
  })
}

export function useReportarParada() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (payload: {
      hojaDeRutaId: string
      paradaId: string
      entregado: boolean
      motivoRechazo?: string
      nombreReceptor?: string
      evidenciaUrl?: string
      observaciones?: string
      /** Se genera una vez por reporte y se repite en cada reintento (misma clave y cuerpo = el servidor no duplica). */
      claveIdempotencia?: string
    }) => api.post<void>(`/api/v1/Logistica/hojas-ruta/${payload.hojaDeRutaId}/reportar-parada`, payload),
    onSuccess: (_, { hojaDeRutaId }) => invalidarPorCambioDeHojaDeRuta(queryClient, hojaDeRutaId),
  })
}

/** Cuerpo de `POST hojas-ruta/{id}/paradas/{paradaId}/entregar` (forward-system #956). */
export type CuerpoEntregaParada = components['schemas']['EntregarParadaCommand']
export type EntregaParadaResultado = components['schemas']['EntregaParadaResultadoDto']
/** Medio con el que cobra el chofer: `tipo` es Efectivo, Transferencia (foto obligatoria) o Cheque. */
export type MedioCobroChofer = components['schemas']['MedioCobroChoferDto']
/** Una línea de la venta de la parada con lo que todavía se puede devolver, sin precios. */
export type LineaParada = components['schemas']['LineaParadaDto']

/**
 * La operación única del chofer: entrega, devolución, cobro mixto y firma en una sola transacción.
 * `claveIdempotencia` va en el cuerpo y se repite en cada reintento: con la misma clave y el mismo
 * cuerpo el servidor devuelve lo que ya registró (`repetida`). Sin reintentos automáticos, como el cobro.
 */
export function useEntregarParada() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ hojaDeRutaId, paradaId, cuerpo }: { hojaDeRutaId: string; paradaId: string; cuerpo: CuerpoEntregaParada }) =>
      api.post<EntregaParadaResultado>(`/api/v1/Logistica/hojas-ruta/${hojaDeRutaId}/paradas/${paradaId}/entregar`, cuerpo),
    retry: false,
    onSuccess: (_, { hojaDeRutaId }) => invalidarPorCambioDeHojaDeRuta(queryClient, hojaDeRutaId),
  })
}

/** Medios de cobro del chofer (`GET /Logistica/medios-cobro`, con MOD_VIAJES: el catálogo completo pide configuración). */
export function useMediosCobroChofer(enabled: boolean) {
  return useQuery({
    queryKey: logisticaKeys.mediosCobro(),
    queryFn: ({ signal }) => api.get<MedioCobroChofer[]>('/api/v1/Logistica/medios-cobro', { signal }),
    enabled,
    staleTime: 10 * 60_000,
  })
}

/**
 * Lo que el cliente puede devolver en la entrega: las líneas de la venta de la parada
 * (`GET /Logistica/hojas-ruta/{id}/paradas/{paradaId}/lineas`, forward-system #971). Alcanza con
 * poder ver la hoja (el chofer asignado o quien arma viajes): no pide Ventas:Read.
 */
export function useLineasParada(hojaDeRutaId: string, paradaId: string, enabled: boolean) {
  return useQuery({
    queryKey: logisticaKeys.lineasParada(hojaDeRutaId, paradaId),
    queryFn: ({ signal }) => api.get<LineaParada[]>(`/api/v1/Logistica/hojas-ruta/${hojaDeRutaId}/paradas/${paradaId}/lineas`, { signal }),
    enabled: enabled && !!hojaDeRutaId && !!paradaId,
    staleTime: 0,
  })
}

/** Same `networkMode` as {@link useIniciarHojaRuta}. */
export function useFinalizarHojaRuta({ networkMode }: { networkMode?: NetworkMode } = {}) {
  const queryClient = useQueryClient()
  return useMutation({
    networkMode,
    mutationFn: (id: string) => api.post<void>(`/api/v1/Logistica/hojas-ruta/${id}/finalizar`),
    onSuccess: () => invalidarPorCambioDeHojaDeRuta(queryClient),
  })
}

// ─────────────────────────────────────────────────────────────────────────────
// Mutations — Picking Board (Batch 1 endpoints)
// ─────────────────────────────────────────────────────────────────────────────

// ─────────────────────────────────────────────────────────────────────────────
// Mutations — Vehiculos CRUD
// ─────────────────────────────────────────────────────────────────────────────
