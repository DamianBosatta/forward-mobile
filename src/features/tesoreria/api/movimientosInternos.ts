import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api, ApiError } from '@/core/api/client'
import { conClave, crearIntento } from '@/core/utils/idempotencia'
import type { components } from '@/libs/api-client/generated/schema'
import { cuentasKeys } from '@/features/cuentas/api/queries'
import { invalidarPorMovimientoInterno } from '@/libs/api-client/invalidaciones'

export type TipoMovimientoInterno = components['schemas']['TipoMovimientoInternoResponse']
/** Sin la clave: `conClave` la agrega por intento. */
export type MovimientoInternoPayload = Omit<components['schemas']['RegistrarMovimientoEntreCuentasCommand'], 'claveIdempotencia'>

/** Tipos activos del catálogo (Transferencia, Depósito, Retiro…), como los configuró la empresa. */
export function useTiposMovimientoInterno() {
  return useQuery({
    queryKey: ['movimientos-internos', 'tipos'],
    queryFn: () => api.get<TipoMovimientoInterno[]>('/api/v1/movimientos-internos/tipos'),
    staleTime: 10 * 60_000,
  })
}

/** Movimiento entre cuentas propias. Sin reintentos: repetirlo movería la plata dos veces. */
/**
 * Una clave por intento: el reintento o el doble toque del mismo movimiento manda la misma (ver `crearIntento`). Es plata:
 * la clave se guarda en el teléfono por usuario (MF-01), así que reenviar el mismo movimiento tras cerrar la app tampoco lo
 * mueve dos veces.
 */
const intentoMovimientoInterno = crearIntento('movimiento-interno')

export function useRegistrarMovimientoInterno() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (payload: MovimientoInternoPayload) =>
      conClave(intentoMovimientoInterno, payload, (cuerpo) => api.post<string>('/api/v1/movimientos-internos', cuerpo)),
    retry: false,
    onSuccess: () => invalidarPorMovimientoInterno(qc),
  })
}

export type SaldoRestante = components['schemas']['SaldoRestanteCuentaDto']

/**
 * Cuánto queda en la cuenta de origen si sale `monto` ("Te quedan $ X en la caja"), calculado por el
 * servidor (`GET /cuentas-corrientes/propias/{id}/saldo-restante`, MOD_CC:Read). No registra nada.
 * Null con un servidor anterior (404, esperado) o si la cuenta no es una propia activa. Sin
 * `conCuentasCorrientes` (MOD_CC:Read) no se pide: el servidor contestaría 403.
 */
export function useSaldoRestante(cuentaId: string | null, monto: number | null, conCuentasCorrientes: boolean) {
  return useQuery({
    queryKey: [...cuentasKeys.all, 'saldo-restante', cuentaId, monto],
    enabled: conCuentasCorrientes && !!cuentaId && monto != null && monto > 0,
    retry: false,
    queryFn: async (): Promise<SaldoRestante | null> => {
      try {
        return await api.get<SaldoRestante>(
          `/api/v1/cuentas-corrientes/propias/${cuentaId}/saldo-restante?monto=${monto}`,
          { estadosEsperados: [404] },
        )
      } catch (e) {
        if (e instanceof ApiError && e.status === 404) return null
        throw e
      }
    },
  })
}
