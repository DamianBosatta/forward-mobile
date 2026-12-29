import { useQuery } from '@tanstack/react-query'
import { api } from '@/core/api/client'
import { ventasKeys } from '@/libs/api-client/ventas'
import type { components } from '@/libs/api-client/generated/schema'

type PendientesDeDeposito = components['schemas']['PendientesAutorizacionDepositoDto']

/**
 * Cuántas ventas por autorizar hay en los otros depósitos. Un servidor sin el endpoint responde 404 (esperado): la
 * bandeja queda con su vacío de siempre. No se guarda en el teléfono.
 */
export function usePendientesEnOtrosDepositos(depositoId: string | null, enabled: boolean) {
  return useQuery({
    queryKey: [...ventasKeys.all, 'pendientes-autorizacion', 'otros-depositos', depositoId] as const,
    queryFn: () => api.get<PendientesDeDeposito[]>('/api/v1/Ventas/pendientes-autorizacion/otros-depositos', { estadosEsperados: [404] }),
    // La bandeja la habilita recién cuando terminó de traer la suya: cada vez se vuelve a preguntar.
    staleTime: 0,
    retry: false,
    enabled: enabled && depositoId !== null,
    meta: { persist: false },
  })
}
