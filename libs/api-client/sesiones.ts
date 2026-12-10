// Device permission of the fingerprint (api-contract, "Permiso de dispositivo para la huella").
import { api } from '@/core/api/client'
import type { components } from './generated/schema'

const SESIONES = '/api/v1/Sessions'

export type PermisoDeDispositivo = components['schemas']['PermisoDeDispositivoDto']
type EmitirPermisoDeDispositivo = components['schemas']['EmitirPermisoDeDispositivoRequest']

/**
 * POST /Sessions/dispositivo: the permission comes back once. Expected, not an app error: 400 (wrong password or
 * locked account), 404 (a server from before the permission existed) and 429.
 */
export function emitirPermisoDeDispositivo(cuerpo: EmitirPermisoDeDispositivo): Promise<PermisoDeDispositivo> {
  return api.post<PermisoDeDispositivo>(`${SESIONES}/dispositivo`, cuerpo, { estadosEsperados: [400, 404, 429] } as RequestInit)
}

/** DELETE /Sessions/{id}: revokes a permission. 404 means it was already revoked; 403, that it is someone else's. */
export function anularPermisoDeDispositivo(id: string): Promise<void> {
  return api.delete<void>(`${SESIONES}/${encodeURIComponent(id)}`, undefined, { estadosEsperados: [403, 404] } as RequestInit)
}
