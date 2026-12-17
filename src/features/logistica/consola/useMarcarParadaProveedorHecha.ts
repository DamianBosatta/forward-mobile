import { useMutation, useQueryClient } from '@tanstack/react-query'
import { api } from '@/core/api/client'
import { invalidarPorCambioDeHojaDeRuta } from '@/libs/api-client/invalidaciones'
import type { CuerpoParadaProveedorHecha } from './paradaProveedor'

/**
 * Marks a supplier stop as done (T13/S20). Idempotent on the server (same key = same answer). It moves no money:
 * "Pagar" is a reminder. No automatic retries: the driver taps again with the same key.
 */
export function useMarcarParadaProveedorHecha() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ hojaDeRutaId, paradaProveedorId, cuerpo }: { hojaDeRutaId: string; paradaProveedorId: string; cuerpo: CuerpoParadaProveedorHecha }) =>
      api.post<unknown>(`/api/v1/Logistica/hojas-ruta/${hojaDeRutaId}/paradas-proveedor/${paradaProveedorId}/hecha`, cuerpo),
    retry: false,
    onSuccess: (_, { hojaDeRutaId }) => invalidarPorCambioDeHojaDeRuta(qc, hojaDeRutaId),
  })
}
