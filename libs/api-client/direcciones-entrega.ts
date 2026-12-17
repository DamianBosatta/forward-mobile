import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api } from '@/core/api/client'
import type { components } from './generated/schema'
import { invalidarPorCambioDeSocio } from './invalidaciones'

/** Una dirección de entrega del cliente, tal como la manda el servidor (`GET /socios-comerciales/{id}/direcciones`). */
export type DireccionEntrega = components['schemas']['DireccionEntregaDto']
/** Lo que se manda al agregar una dirección nueva (`POST /socios-comerciales/{id}/direcciones`). */
export type DatosDireccionEntrega = components['schemas']['DatosDireccionEntregaDto']

export const direccionesEntregaKeys = {
  all: ['direcciones-entrega'] as const,
  delCliente: (clienteId: string) => [...direccionesEntregaKeys.all, clienteId] as const,
}

/** Las direcciones de entrega activas del cliente (la principal incluida). Sin cliente no pide nada. */
export function useDireccionesEntrega(clienteId: string | undefined) {
  return useQuery({
    queryKey: direccionesEntregaKeys.delCliente(clienteId ?? ''),
    queryFn: async () => {
      const lista = await api.get<DireccionEntrega[]>(`/api/v1/socios-comerciales/${clienteId}/direcciones`)
      return Array.isArray(lista) ? lista : []
    },
    enabled: !!clienteId,
    staleTime: 30_000,
  })
}

/** Agrega una dirección al cliente y devuelve su id. El vendedor puede agregar (S5); editar o borrar no va por acá. */
export function useCrearDireccionEntrega(clienteId: string | undefined) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (datos: DatosDireccionEntrega) => api.post<string>(`/api/v1/socios-comerciales/${clienteId}/direcciones`, datos),
    onSuccess: () => invalidarPorCambioDeSocio(qc),
  })
}
