import { useQuery, useInfiniteQuery, type InfiniteData } from '@tanstack/react-query'
import { api } from '@/core/api/client'
import { conservaLoGuardado } from '@/core/api/errores'
import type { components } from '@/libs/api-client/generated/schema'
import type { RangoDeDias } from '../lib/periodo'
import type {
  CuentaCorrienteResumenDto,
  MovimientoCuentaDto,
  GetMovimientosCuentaDto,
  EstadoCuentaDto,
  MovimientoSocioDto,
  MovimientoSocioDtoPaginatedResponse,
  TipoCuentaSocio,
} from '@/libs/api-client/types'

// ─── Re-exports for consumers that import from this module directly ────────────
export type {
  CuentaCorrienteResumenDto,
  MovimientoCuentaDto,
  GetMovimientosCuentaDto,
  EstadoCuentaDto,
  MovimientoSocioDto,
}

// Backward-compatible aliases — remove after all call sites are updated.
export type CuentaCorrienteResumen = CuentaCorrienteResumenDto
export type MovimientoCuentaDetalle = MovimientoCuentaDto
export type GetMovimientosCuentaResponse = GetMovimientosCuentaDto

// ─── Query Keys ───────────────────────────────────────────────────────────────

export const cuentasKeys = {
  all: ['cuentas-corrientes'] as const,
  lists: () => [...cuentasKeys.all, 'list'] as const,
  propias: (activo?: boolean) => [...cuentasKeys.lists(), 'propias', activo] as const,
  movimientos: (id: string, rango?: RangoDeDias) => [...cuentasKeys.all, 'detail', id, 'movimientos', rango ?? null] as const,
  movimientosSocio: (socioId: string, cuenta: 'ambas' | TipoCuentaSocio, rango?: RangoDeDias) =>
    [...cuentasKeys.all, 'socio', socioId, 'movimientos', cuenta, rango ?? null] as const,
  deudasResumen: () => [...cuentasKeys.all, 'deudas', 'resumen'] as const,
  estadoSocio: (socioId: string) => [...cuentasKeys.all, 'estado-cuenta', socioId] as const,
}

// ─── Hooks ────────────────────────────────────────────────────────────────────

export type DeudasResumen = components['schemas']['DeudasResumenDto']

/**
 * Totales de deuda: lo que deben los clientes y lo que se debe a proveedores (`GET /deudas/resumen`, MOD_PAGOS:Read).
 * Una sola consulta para Inicio y Cuentas; pedirla solo si el usuario tiene ese permiso (`enabled`).
 */
export function useDeudasResumen(enabled: boolean) {
  return useQuery({
    queryKey: cuentasKeys.deudasResumen(),
    queryFn: () => api.get<DeudasResumen>('/api/v1/deudas/resumen'),
    staleTime: 30_000,
    enabled,
  })
}

export type DeudaProveedor = components['schemas']['DeudaSocioDto']
type DeudasProveedoresPagina = components['schemas']['DeudasSocioPagedResult']

/**
 * Lo que se le debe a cada proveedor, de a 20 (`GET /deudas/proveedores`, MOD_PAGOS:Read). `deudaTotal` viene en
 * toda página: es la suma de todo el filtro, no de lo cargado; no se suma en el teléfono.
 */
export function useDeudasProveedores(enabled: boolean) {
  return useInfiniteQuery({
    queryKey: [...cuentasKeys.all, 'deudas', 'proveedores'] as const,
    queryFn: ({ pageParam = 1 }) => api.get<DeudasProveedoresPagina>(`/api/v1/deudas/proveedores?PageNumber=${pageParam}&PageSize=20`),
    getNextPageParam: (ultima) => (ultima?.pagina?.hasNextPage ? (ultima.pagina.page ?? 1) + 1 : undefined),
    initialPageParam: 1,
    staleTime: 30_000,
    enabled,
  })
}

/** Estado de cuenta de un socio (saldo actual, a favor y pendientes). Pedirlo solo si el servidor dijo que se puede ver. */
export function useEstadoCuentaSocio(socioId: string, enabled = true) {
  return useQuery({
    queryKey: cuentasKeys.estadoSocio(socioId),
    queryFn: () => api.get<EstadoCuentaDto>(`/api/v1/cuentas-corrientes/socios/${socioId}/estado-cuenta`),
    enabled: enabled && !!socioId,
    staleTime: 30_000,
  })
}

/** Movimientos de una cuenta, del más nuevo al más viejo, de a 20 (el servidor pagina y ordena). */
export function useCuentaMovimientos(cuentaId: string | null | undefined, enabled = true, rango?: RangoDeDias) {
  return useInfiniteQuery({
    queryKey: cuentasKeys.movimientos(cuentaId ?? '', rango),
    queryFn: async ({ pageParam = 1 }) => {
      const res = await api.get<GetMovimientosCuentaDto>(
        `/api/v1/cuentas-corrientes/${cuentaId}/movimientos?pageNumber=${pageParam}&pageSize=20${rango ? `&fechaDesde=${rango.desde}&fechaHasta=${rango.hasta}` : ''}`
      )
      return res
    },
    getNextPageParam: (lastPage) => {
      if (!lastPage?.movimientos) return undefined
      const { page, totalPages } = lastPage.movimientos
      return page && totalPages && page < totalPages ? page + 1 : undefined
    },
    initialPageParam: 1,
    enabled: enabled && !!cuentaId,
    staleTime: 15_000,
  })
}

/**
 * Movimientos de las DOS cuentas de un socio en una sola lista paginada (forward-system #905): del más
 * nuevo al más viejo, de a 20, con el vencimiento y a qué se aplicó cada crédito. `cuenta` deja una sola.
 *
 * La primera página es la que decide si el endpoint sirve: cualquier falla (404 de un servidor que no lo
 * tiene, 500, sin red, timeout) o una respuesta que no es una página da `null` y la pantalla vuelve a
 * pedir cada cuenta por separado, así que un problema de este endpoint nunca rompe la cuenta corriente.
 * La excepción: si el pedido no tuvo respuesta y el teléfono ya tiene movimientos de este endpoint, es un error y no
 * `null`, porque ese `null` pisaba la lista guardada y los pedidos por cuenta tampoco iban a contestar.
 * Una falla en la página 2 o posterior sí es un error: la lista ya mostrada se conserva y se puede reintentar.
 */
export function useMovimientosSocio(socioId: string, cuenta: 'ambas' | TipoCuentaSocio, enabled = true, rango?: RangoDeDias) {
  return useInfiniteQuery({
    queryKey: cuentasKeys.movimientosSocio(socioId, cuenta, rango),
    queryFn: async ({ pageParam = 1, client, queryKey }): Promise<MovimientoSocioDtoPaginatedResponse | null> => {
      const filtro = (cuenta === 'ambas' ? '' : `&cuenta=${cuenta}`) + (rango ? `&desde=${rango.desde}&hasta=${rango.hasta}` : '')
      try {
        const res = await api.get<MovimientoSocioDtoPaginatedResponse>(
          `/api/v1/cuentas-corrientes/socios/${socioId}/movimientos?pageNumber=${pageParam}&pageSize=20${filtro}`,
          { estadosEsperados: [404] },
        )
        if (Array.isArray(res?.items)) return res
        if (pageParam > 1) throw new Error('Respuesta inesperada del servidor.')
        return null
      } catch (e) {
        if (pageParam > 1) throw e
        const guardado = client.getQueryData<InfiniteData<MovimientoSocioDtoPaginatedResponse | null>>(queryKey)
        if (conservaLoGuardado(e, guardado?.pages[0] != null)) throw e
        return null
      }
    },
    getNextPageParam: (lastPage) => {
      if (!lastPage) return undefined
      const { page, totalPages } = lastPage
      return page && totalPages && page < totalPages ? page + 1 : undefined
    },
    initialPageParam: 1,
    enabled: enabled && !!socioId,
    staleTime: 15_000,
  })
}
