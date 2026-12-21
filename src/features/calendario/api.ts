import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api } from '@/core/api/client'
import type { EstadoTarea } from './tarea'
import { invalidarCalendario } from '@/libs/api-client/invalidaciones'
import type { components } from '@/libs/api-client/generated/schema'

/**
 * Cambia el estado de una tarea (`POST /calendario/eventos/{id}/estado`). Lo usan quien la creó, un asignado o quien tiene
 * CAP_ASIGNAR_TAREAS: lo decide el servidor (403 `TareaSinPermiso`). El estado también pinta el evento, así que se
 * vuelve a pedir todo el calendario. Va acá y no en `libs/api-client` porque el cliente generado todavía no la trae.
 */
export function useCambiarEstadoTarea() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ id, estado }: { id: string; estado: EstadoTarea }) => api.post<string>(`/api/v1/Calendario/eventos/${id}/estado`, { estado }),
    onSuccess: () => invalidarCalendario(qc),
  })
}

export type UsuarioOpcion = components['schemas']['UsuarioOpcionDto']

/** A quién se le puede encargar una tarea (`GET /Users/opciones`: id y nombre, sin datos de más). Solo se pide con CAP_ASIGNAR_TAREAS. */
export function useUsuariosOpciones(habilitado: boolean) {
  return useQuery({
    queryKey: ['usuarios', 'opciones'],
    queryFn: () => api.get<UsuarioOpcion[]>('/api/v1/Users/opciones'),
    enabled: habilitado,
    staleTime: 60_000,
  })
}
