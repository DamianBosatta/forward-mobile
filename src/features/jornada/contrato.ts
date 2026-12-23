import { api, type OpcionesGet } from '@/core/api/client'
import type { components } from '@/libs/api-client/generated/schema'
import type { PosicionViaje } from '@/libs/api-client/types'

/**
 * Contrato de la jornada del vendedor (`/api/v1/Jornadas`), derivado del generado (`schema.ts`). El esquema marca todo
 * opcional y su nulabilidad no coincide con la del servidor: se ajusta solo acá. Los instantes van en UTC.
 */
const BASE = '/api/v1/Jornadas'

type Esquemas = components['schemas']

/** La API escribe todas las propiedades; `N` son las que de verdad pueden venir en null. */
type Llega<T, N extends keyof T = never> = {
  [K in keyof T]-?: K extends N ? NonNullable<T[K]> | null : NonNullable<T[K]>
}

export type ResumenJornada = Llega<Esquemas['ResumenDeJornadaDto']>

export type JornadaPropia = Omit<Llega<Esquemas['JornadaPropiaDto'], 'cerradaEn'>, 'resumen'> & { resumen: ResumenJornada }

export type JornadaActual = Omit<Llega<Esquemas['JornadaActualDto']>, 'jornada' | 'cierreAutomaticoPendiente'> & {
  jornada: JornadaPropia | null
  cierreAutomaticoPendiente: Llega<Esquemas['CierreAutomaticoPendienteDto']> | null
}

export type EstadoEnVivo = Llega<Esquemas['EnVivoPropioDto'], 'enVivoHasta'>

export type RespuestaDePuntos = Llega<Esquemas['PosicionesDeJornadaDto'], 'enVivoHasta'>

/** Tope del contrato por llamada. */
export const MAX_PUNTOS_POR_LOTE = 100

/** Cualquier error de la consulta en curso: se vuelve a preguntar en la próxima lectura, así que no se registra. */
const TODO_ERROR = Array.from({ length: 200 }, (_, i) => 400 + i)

/** Todo sale sin relojes de JS: un pedido hecho con la pantalla prendida puede contestarse con el teléfono ya en el bolsillo. */
const SIN_RELOJ = { sinReloj: true } satisfies OpcionesGet

export const jornadasApi = {
  actual: () => api.get<JornadaActual>(`${BASE}/actual`, SIN_RELOJ),
  iniciar: (cuerpo: Llega<Esquemas['IniciarJornadaCommand']>) => api.post<JornadaPropia>(BASE, cuerpo, SIN_RELOJ),
  ubicacion: (id: string, conUbicacion: boolean) =>
    api.put<JornadaPropia>(`${BASE}/${id}/ubicacion`, { conUbicacion } satisfies Esquemas['CambiarUbicacionDeJornadaCommand'], SIN_RELOJ),
  posiciones: (id: string, posiciones: PosicionViaje[]) =>
    api.post<RespuestaDePuntos>(`${BASE}/${id}/posiciones`, { posiciones } satisfies Esquemas['RegistrarPosicionesJornadaCommand'], SIN_RELOJ),
  enVivo: (id: string) => api.get<EstadoEnVivo>(`${BASE}/${id}/en-vivo`, { ...SIN_RELOJ, estadosEsperados: TODO_ERROR }),
  cerrar: (id: string, cerradaEn: string) =>
    api.post<JornadaPropia>(`${BASE}/${id}/cerrar`, { cerradaEn } satisfies Esquemas['CerrarJornadaCommand'], SIN_RELOJ),
  cierreVisto: (id: string) => api.post<boolean>(`${BASE}/${id}/cierre-automatico/visto`, undefined, SIN_RELOJ),
}
