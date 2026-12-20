import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api } from '@/core/api/client'
import { conClave, crearIntento } from '@/core/utils/idempotencia'
import type { components } from '@/libs/api-client/generated/schema'
import { invalidarCaja } from '@/libs/api-client/invalidaciones'

export type TransferenciaEfectivo = components['schemas']['TransferenciaEfectivoDto']
export type DestinoTransferenciaEfectivo = components['schemas']['DestinoTransferenciaEfectivoDto']
export type CuentaDeEfectivo = components['schemas']['TipoCuentaSocio']
/** Sin la clave ni la caja: `conClave` agrega la clave por intento y la caja va en la ruta. */
export type EnvioDeEfectivo = Omit<components['schemas']['EnviarTransferenciaEfectivoCommand'], 'claveIdempotencia'>

export const transferenciasEfectivoKeys = {
  /** Con `soloEnTransito=false` el servidor devuelve las últimas 100 en cualquier estado. */
  lista: ['caja', 'transferencias', 'todas'] as const,
  destinos: ['caja', 'transferencias', 'destinos'] as const,
}

/** Las transferencias del depósito de la sesión, enviadas o por recibir (últimas 100, cualquier estado). */
export function useTransferenciasEfectivo(enabled = true) {
  return useQuery({
    queryKey: transferenciasEfectivoKeys.lista,
    queryFn: async () => (await api.get<TransferenciaEfectivo[]>('/api/v1/Cajas/transferencias?soloEnTransito=false')) ?? [],
    enabled,
    staleTime: 30_000,
  })
}

/** Depósitos activos a los que una caja puede mandar efectivo (id y nombre). */
export function useDestinosTransferenciaEfectivo(enabled = true) {
  return useQuery({
    queryKey: transferenciasEfectivoKeys.destinos,
    queryFn: async () => (await api.get<DestinoTransferenciaEfectivo[]>('/api/v1/Cajas/transferencias/destinos')) ?? [],
    enabled,
    staleTime: 5 * 60_000,
  })
}

/** La plata cambió de caja (o volvió): cajas y lista quedan viejas, también tras un 409 (alguien más la resolvió). */
function useRefrescarPorTransferencia() {
  const qc = useQueryClient()
  return () => Promise.all([invalidarCaja(qc), qc.invalidateQueries({ queryKey: ['caja', 'transferencias'] })])
}

// Es plata: una clave por intento, guardada en el teléfono (ver `crearIntento`); reenviar lo mismo no la mueve dos veces.
const intentoEnviar = crearIntento('transferencia-efectivo-enviar')
const intentoRecibir = crearIntento('transferencia-efectivo-recibir')
const intentoRechazar = crearIntento('transferencia-efectivo-rechazar')
const intentoCancelar = crearIntento('transferencia-efectivo-cancelar')

/** Sale de la caja ABIERTA del origen y queda en tránsito (`POST /Cajas/{cajaId}/transferencias`). */
export function useEnviarTransferenciaEfectivo() {
  const refrescar = useRefrescarPorTransferencia()
  return useMutation({
    mutationFn: ({ cajaId, ...cuerpo }: { cajaId: string } & EnvioDeEfectivo) => {
      const ruta = `/api/v1/Cajas/${cajaId}/transferencias`
      return conClave(intentoEnviar, cuerpo, (c) => api.post<TransferenciaEfectivo>(ruta, c), ruta)
    },
    retry: false,
    onSettled: refrescar,
  })
}

/** La caja del destino la recibe: el efectivo entra en su caja abierta. */
export function useRecibirTransferenciaEfectivo() {
  const refrescar = useRefrescarPorTransferencia()
  return useMutation({
    mutationFn: (transferenciaId: string) => {
      const ruta = `/api/v1/Cajas/transferencias/${transferenciaId}/recibir`
      return conClave(intentoRecibir, {}, (c) => api.post<TransferenciaEfectivo>(ruta, c), ruta)
    },
    retry: false,
    onSettled: refrescar,
  })
}

/** El destino la rechaza, con motivo: la plata vuelve a la caja abierta del origen. */
export function useRechazarTransferenciaEfectivo() {
  const refrescar = useRefrescarPorTransferencia()
  return useMutation({
    mutationFn: ({ transferenciaId, motivo }: { transferenciaId: string; motivo: string }) => {
      const ruta = `/api/v1/Cajas/transferencias/${transferenciaId}/rechazar`
      return conClave(intentoRechazar, { motivo }, (c) => api.post<TransferenciaEfectivo>(ruta, c), ruta)
    },
    retry: false,
    onSettled: refrescar,
  })
}

/** El origen la cancela antes de que la reciban: la plata vuelve a su caja abierta. */
export function useCancelarTransferenciaEfectivo() {
  const refrescar = useRefrescarPorTransferencia()
  return useMutation({
    mutationFn: (transferenciaId: string) => {
      const ruta = `/api/v1/Cajas/transferencias/${transferenciaId}/cancelar`
      return conClave(intentoCancelar, {}, (c) => api.post<TransferenciaEfectivo>(ruta, c), ruta)
    },
    retry: false,
    onSettled: refrescar,
  })
}
