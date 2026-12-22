import { api } from '@/core/api/client'
import type { PosicionViaje } from '@/libs/api-client/types'

/**
 * Contrato de la jornada del vendedor (`/api/v1/Jornadas`), escrito a mano hasta que el cliente generado lo traiga.
 * Es el único archivo que lo conoce: al regenerar, se reemplaza por esos tipos. Los instantes van en UTC.
 */
const BASE = '/api/v1/Jornadas'

export interface ResumenJornada {
  cantidadVentas: number
  totalVentas: number
  cantidadCobros: number
  totalCobros: number
}

export interface JornadaPropia {
  id: string
  iniciadaEn: string
  cerradaEn: string | null
  cierreAutomaticoEl: string
  cerradaSola: boolean
  conUbicacion: boolean
  resumen: ResumenJornada
}

export interface JornadaActual {
  requiereJornada: boolean
  jornada: JornadaPropia | null
  cierreAutomaticoPendiente: { jornadaId: string; fecha: string; hora: string } | null
  horaRecordatorio: string
  segundosEntrePuntos: number
  segundosEntreConsultasEnVivo: number
  segundosEntrePuntosEnVivo: number
}

export interface EstadoEnVivo {
  jornadaAbierta: boolean
  enVivoHasta: string | null
}

export interface RespuestaDePuntos extends EstadoEnVivo {
  recibidas: number
  descartadas: number
}

/** Tope del contrato por llamada. */
export const MAX_PUNTOS_POR_LOTE = 100

/** Cualquier error de la consulta en curso: se vuelve a preguntar en la próxima lectura, así que no se registra. */
const TODO_ERROR = Array.from({ length: 200 }, (_, i) => 400 + i)

export const jornadasApi = {
  actual: () => api.get<JornadaActual>(`${BASE}/actual`),
  iniciar: (cuerpo: { id: string; iniciadaEn: string; conUbicacion: boolean }) => api.post<JornadaPropia>(BASE, cuerpo),
  ubicacion: (id: string, conUbicacion: boolean) => api.put<JornadaPropia>(`${BASE}/${id}/ubicacion`, { conUbicacion }),
  posiciones: (id: string, posiciones: PosicionViaje[]) => api.post<RespuestaDePuntos>(`${BASE}/${id}/posiciones`, { posiciones }),
  enVivo: (id: string) => api.get<EstadoEnVivo>(`${BASE}/${id}/en-vivo`, { estadosEsperados: TODO_ERROR }),
  cerrar: (id: string, cerradaEn: string) => api.post<JornadaPropia>(`${BASE}/${id}/cerrar`, { cerradaEn }),
  cierreVisto: (id: string) => api.post<void>(`${BASE}/${id}/cierre-automatico/visto`),
}
