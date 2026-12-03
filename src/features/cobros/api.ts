import { useMutation, useQueryClient } from '@tanstack/react-query'
import { api } from '@/core/api/client'
import type { CuerpoCobroParada, CuerpoNoCobroParada } from './paradaCobro'
import { invalidarPorCobroDeParada } from '@/libs/api-client/invalidaciones'

const URL_PARADA = (hojaDeRutaId: string, paradaCobroId: string) =>
  `/api/v1/Logistica/hojas-ruta/${hojaDeRutaId}/paradas-cobro/${paradaCobroId}`

interface Destino { hojaDeRutaId: string; paradaCobroId: string }

/**
 * Registra el cobro de una parada de solo cobro (S9). La clave de idempotencia viaja en el cuerpo: repetir el
 * mismo cuerpo devuelve lo ya registrado (`repetida`). Sin reintentos automáticos, como el cobro de la entrega.
 */
export function useCobrarParadaCobro() {
  const qc = useQueryClient()
  return useMutation({
    // MR-03: sin señal falla en el acto en vez de quedar en pausa; la consola (`ParadasCobro`) toma ese error "sin
    // respuesta" y lo guarda en su cola con la misma clave, que sale una sola vez al volver la señal.
    networkMode: 'always',
    mutationFn: ({ hojaDeRutaId, paradaCobroId, cuerpo }: Destino & { cuerpo: CuerpoCobroParada }) =>
      api.post<unknown>(`${URL_PARADA(hojaDeRutaId, paradaCobroId)}/cobrar`, cuerpo),
    retry: false,
    onSuccess: (_, { hojaDeRutaId }) => invalidarPorCobroDeParada(qc, hojaDeRutaId),
  })
}

/** "No cobré" con su motivo obligatorio (S10). El mismo motivo repetido es 200; otro motivo es 409. */
export function useNoCobrarParadaCobro() {
  const qc = useQueryClient()
  return useMutation({
    // MR-03: igual que el cobro de la parada (falla en el acto y la consola lo encola).
    networkMode: 'always',
    mutationFn: ({ hojaDeRutaId, paradaCobroId, cuerpo }: Destino & { cuerpo: CuerpoNoCobroParada }) =>
      api.post<unknown>(`${URL_PARADA(hojaDeRutaId, paradaCobroId)}/no-cobrada`, cuerpo),
    retry: false,
    onSuccess: (_, { hojaDeRutaId }) => invalidarPorCobroDeParada(qc, hojaDeRutaId),
  })
}
