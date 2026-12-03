import { useQuery, useInfiniteQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { api } from '@/core/api/client'
import { conClave, crearIntento } from '@/core/utils/idempotencia'
import { buildAnularCompraPayload } from './anular-compra'
import type { Compra, CompraDtoList, CompraDto, PagedResult, CreateCompraRequest, EstadoCompra } from './types'
import type { components } from './generated/schema'
import { invalidarPorCambioDeCompra } from './invalidaciones'

type ComprobanteCompraInput = components['schemas']['ComprobanteCompraInput']

/** Filtros que comparten la lista y el resumen: el servidor los interpreta igual en los dos. */
export interface ComprasFiltroParams {
  /** yyyy-MM-dd (día de negocio) */
  fechaDesde?: string
  fechaHasta?: string
  searchTerm?: string
}

export interface ComprasListParams extends ComprasFiltroParams {
  pageSize?: number
  /** Estados a traer (`Estados` del servidor); sin estados, todos. */
  estados?: EstadoCompra[]
}

/** GET /api/v1/Compras/borradores/mios — BorradorCompraDto. */
export interface BorradorCompra {
  id: string
  version: number
  proveedorId: string
  proveedorNombre: string
  depositoId: string
  fechaModificacion: string
  cantidadLineas: number
}

/** GET /api/v1/Compras/resumen — ComprasResumenDto. */
export type ComprasResumenDto = components['schemas']['ComprasResumenDto']

function filtroQuery(params: ComprasFiltroParams): URLSearchParams {
  const sp = new URLSearchParams()
  if (params.fechaDesde) sp.set('FechaDesde', params.fechaDesde)
  if (params.fechaHasta) sp.set('FechaHasta', params.fechaHasta)
  if (params.searchTerm) sp.set('SearchTerm', params.searchTerm)
  return sp
}

export const comprasKeys = {
  all: ['compras'] as const,
  lists: () => [...comprasKeys.all, 'list'] as const,
  list: (params: { pageNumber?: number; pageSize?: number }) => [...comprasKeys.lists(), params] as const,
  infinite: (params: ComprasListParams) => [...comprasKeys.all, 'infinite', params] as const,
  resumen: (params: ComprasFiltroParams) => [...comprasKeys.all, 'resumen', params] as const,
  borradoresMios: () => [...comprasKeys.all, 'borradores', 'mios'] as const,
  details: () => [...comprasKeys.all, 'detail'] as const,
  detail: (id: string) => [...comprasKeys.details(), id] as const,
}

/**
 * Conserva los datos previos solo si cambió la búsqueda dentro del mismo rango de fechas y los
 * mismos estados; al cambiar de período o de pestaña se ve la carga, no las filas y totales de antes.
 */
function mismoRango(a: unknown, b: ComprasListParams) {
  const prev = a as ComprasListParams | undefined
  return !!prev && prev.fechaDesde === b.fechaDesde && prev.fechaHasta === b.fechaHasta
    && (prev.estados ?? []).join() === (b.estados ?? []).join()
}

// ── Queries ──────────────────────────────────────────────────────────────────

/**
 * Hook para scroll infinito en lista de compras
 */
export function useInfiniteCompras(params: ComprasListParams = {}, options: { enabled?: boolean } = {}) {
  return useInfiniteQuery({
    queryKey: comprasKeys.infinite(params),
    enabled: options.enabled ?? true,
    queryFn: ({ pageParam = 1, signal }) => {
      const sp = filtroQuery(params)
      for (const e of params.estados ?? []) sp.append('Estados', e)
      sp.set('PageNumber', String(pageParam))
      sp.set('PageSize', String(params.pageSize ?? 20))
      return api.get<PagedResult<CompraDtoList>>(`/api/v1/Compras?${sp}`, { signal })
    },
    initialPageParam: 1,
    getNextPageParam: (lastPage) => {
      if (lastPage.hasNextPage) {
        return lastPage.page + 1
      }
      return undefined
    },
    staleTime: 30_000,
    placeholderData: (prev, prevQuery) =>
      mismoRango(prevQuery?.queryKey[2], params) ? prev : undefined,
  })
}

/**
 * Totales del servidor para el mismo filtro de la lista (total comprado sin canceladas ni
 * anuladas, y contadores por estado). Mobile no suma las páginas cargadas.
 */
export function useComprasResumen(params: ComprasFiltroParams & { estados?: EstadoCompra[] } = {}) {
  return useQuery({
    queryKey: comprasKeys.resumen(params),
    queryFn: ({ signal }) => {
      const sp = filtroQuery(params)
      // Recortan solo el importe por moneda; los contadores siguen siendo de todos los estados.
      for (const e of params.estados ?? []) sp.append('Estados', e)
      return api.get<ComprasResumenDto>(`/api/v1/Compras/resumen?${sp}`, { signal })
    },
    staleTime: 30_000,
    placeholderData: (prev, prevQuery) =>
      mismoRango(prevQuery?.queryKey[2], params) ? prev : undefined,
  })
}

/** Borradores automáticos de compra del usuario (no aparecen en la lista ni en el resumen). */
export function useBorradoresCompraMios(enabled = true) {
  return useQuery({
    queryKey: comprasKeys.borradoresMios(),
    queryFn: ({ signal }) => api.get<BorradorCompra[]>('/api/v1/Compras/borradores/mios', { signal }),
    enabled,
    staleTime: 30_000,
  })
}

/** Full detail projection — matches GET /api/v1/compras/{id} shape (includes detalles). */
export function useCompra(id: string) {
  return useQuery({
    queryKey: comprasKeys.detail(id),
    queryFn: ({ signal }) => api.get<CompraDto>(`/api/v1/Compras/${id}`, { signal }),
    enabled: !!id,
  })
}

/// ── Mutations ────────────────────────────────────────────────────────────────

/** Una clave por intento (ver `crearIntento`): el reintento o el doble toque de la misma operación manda la misma. */
const intentoCrearCompra = crearIntento('CrearCompra')
const intentoConfirmarCompra = crearIntento('ConfirmarCompra')
const intentoRecibirCompra = crearIntento('RecibirCompra')
const intentoIniciarBorradorCompra = crearIntento('IniciarBorradorCompra')
const intentoGuardarCompra = crearIntento('GuardarCompra')
const intentoGuardarNotaPedido = crearIntento('GuardarNotaPedido')
const intentoDescartarBorradorCompra = crearIntento('DescartarBorradorCompra')
const intentoFotoFacturaCompra = crearIntento('FotoFacturaCompra')
const intentoComprobanteCompra = crearIntento('ComprobanteCompra')

/** Confirma una compra (nota de pedido → confirmada). Una sola copia: el hook y el autoguardado del borrador la usan. */
const confirmarCompra = (id: string) =>
  conClave(intentoConfirmarCompra, { compraId: id }, (cuerpo) => api.post<void>(`/api/v1/Compras/${id}/confirmar`, cuerpo), id)

export function useCreateCompra() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (data: CreateCompraRequest) => conClave(intentoCrearCompra, data, (cuerpo) => api.post<Compra>('/api/v1/Compras', cuerpo)),
    onSuccess: () => invalidarPorCambioDeCompra(queryClient),
  })
}

export function useCancelarCompra() {
  const queryClient = useQueryClient()
  return useMutation({
    // MR-03: anular falla en el acto sin señal ("Sin conexión…") en vez de quedar en pausa hasta que vuelva la red.
    networkMode: 'always',
    mutationFn: ({ id, motivo }: { id: string; motivo: string }) =>
      api.delete<void>(`/api/v1/Compras/${id}/anular`, buildAnularCompraPayload(motivo)),
    onSuccess: () => invalidarPorCambioDeCompra(queryClient),
  })
}

export function useConfirmarCompra() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: confirmarCompra,
    onSuccess: () => invalidarPorCambioDeCompra(queryClient),
  })
}

export function useRecibirCompra() {
  const queryClient = useQueryClient()
  return useMutation({
    /**
     * `fechaFacturaProveedor` (yyyy-MM-dd) es obligatoria si la condición de pago es por días desde la factura.
     * `comprobante`: el del proveedor, si se carga al recibir (va en la misma transacción).
     * `lineas` (R22): lo que llegó de cada línea cuando no llegó todo. Va a `recibir-parcial`, que recibe eso
     * y pasa lo que falta a una compra nueva confirmada, en una sola transacción. Sin `lineas`, la de siempre.
     */
    mutationFn: async ({ id, fechaFacturaProveedor, comprobante, lineas }: {
      id: string; fechaFacturaProveedor?: string; comprobante?: ComprobanteCompraInput
      lineas?: components['schemas']['LineaRecibida'][] | null
    }): Promise<CompraFaltante> => {
      if (!lineas) {
        await conClave(
          intentoRecibirCompra,
          { compraId: id, fechaFacturaProveedor: fechaFacturaProveedor ?? null, ...(comprobante ? { comprobante } : {}) },
          (cuerpo) => api.post<void>(`/api/v1/Compras/${id}/recibir`, cuerpo),
          id,
        )
        return {}
      }
      // El número de la compra nueva viene al lado de `data` (R22b): se lee del sobre.
      const { sobre } = await conClave(
        intentoRecibirCompra,
        { fechaFacturaProveedor: fechaFacturaProveedor ?? null, ...(comprobante ? { comprobante } : {}), lineas },
        (cuerpo) => api.postConSobre<string, CompraFaltante>(`/api/v1/Compras/${id}/recibir-parcial`, cuerpo),
        id,
      )
      return { compraFaltanteId: sobre?.compraFaltanteId ?? null, compraFaltanteNumero: sobre?.compraFaltanteNumero ?? null }
    },
    onSuccess: () => invalidarPorCambioDeCompra(queryClient),
  })
}

/** La compra nueva con lo que faltó, si la recepción parcial la creó (RespuestaCompra, R22b). */
export type CompraFaltante = Pick<components['schemas']['RespuestaCompra'], 'compraFaltanteId' | 'compraFaltanteNumero'>

/** Adjunta (o quita, con `null`) la foto de la factura del proveedor (PUT /Compras/{id}/foto-factura, R22b). */
export function useAsignarFotoFacturaCompra() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ id, fotoUrl }: { id: string; fotoUrl: string | null }) =>
      conClave(intentoFotoFacturaCompra, { fotoUrl }, (cuerpo) => api.put<string>(`/api/v1/Compras/${id}/foto-factura`, cuerpo), id),
    onSuccess: () => invalidarPorCambioDeCompra(queryClient),
  })
}

/** Carga o corrige el comprobante del proveedor de una compra recibida (PUT /Compras/{id}/comprobante). */
export function useGuardarComprobanteCompra() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ id, comprobante }: { id: string; comprobante: ComprobanteCompraInput }) =>
      // GuardarComprobanteCompraRequest: los mismos campos del comprobante, planos, más la clave.
      conClave(intentoComprobanteCompra, comprobante, (cuerpo) =>
        api.put<components['schemas']['ComprobanteRecibidoDto']>(`/api/v1/Compras/${id}/comprobante`, cuerpo), id),
    onSuccess: () => invalidarPorCambioDeCompra(queryClient),
  })
}

/**
 * Anula la recepción de una compra recibida (POST /Compras/{id}/anular-recepcion): descuenta el
 * stock que ingresó y revierte la deuda. El servidor exige MOD_COMPRAS:Delete y la capacidad
 * CAP_ANULAR_RECEPCION_COMPRAS, el motivo, y la `version` leída (409 si la compra cambió).
 */
export function useAnularRecepcionCompra() {
  const queryClient = useQueryClient()
  return useMutation({
    // MR-03: anular falla en el acto sin señal ("Sin conexión…") en vez de quedar en pausa hasta que vuelva la red.
    networkMode: 'always',
    mutationFn: ({ id, motivo, version }: { id: string; motivo: string; version: number }) =>
      api.post<string>(`/api/v1/Compras/${id}/anular-recepcion`, { compraId: id, motivo, version }),
    onSuccess: () => invalidarPorCambioDeCompra(queryClient),
  })
}

// ── Borrador con autoguardado (Bloque 9A, PR 3.2) ──────────────────────────────

/** CompraActionResponseDto: lo que devuelven crear borrador, editar y guardar la nota. */
export type CompraActionResponse = components['schemas']['CompraActionResponseDto']

/** Cuerpo de PUT /Compras/{id} (UpdateCompraCommand). */
export interface GuardarCompraBody {
  id: string
  version: number
  proveedorId: string
  depositoId: string
  gastosOperativos: number
  descuentoPorcentaje: number
  detalles: { productoId: string; cantidad: number; costoUnitario: number; monedaCosto: string; unidadCompra: string }[]
}

/** Llamadas sueltas del borrador: el autoguardado las encadena con la versión de cada respuesta. */
export const borradorCompraApi = {
  iniciar: (proveedorId: string, depositoId: string) =>
    conClave(intentoIniciarBorradorCompra, { proveedorId, depositoId }, (cuerpo) => api.post<CompraActionResponse>('/api/v1/Compras/borradores', cuerpo)),
  guardar: (body: GuardarCompraBody) =>
    conClave(intentoGuardarCompra, body, (cuerpo) => api.put<CompraActionResponse>(`/api/v1/Compras/${body.id}`, cuerpo)),
  guardarNota: (id: string, version: number) =>
    conClave(intentoGuardarNotaPedido, { compraId: id, version }, (cuerpo) =>
      api.post<CompraActionResponse>(`/api/v1/Compras/${id}/guardar-nota-pedido`, cuerpo)),
  confirmar: confirmarCompra,
  // Cuerpo vacío: el id de la ruta entra en la huella para que dos borradores no compartan la clave.
  descartar: (id: string) =>
    conClave(intentoDescartarBorradorCompra, {}, (cuerpo) => api.post<boolean>(`/api/v1/Compras/${id}/descartar-borrador`, cuerpo), id),
}
