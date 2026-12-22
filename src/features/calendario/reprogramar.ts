import { useMutation, useQueryClient } from '@tanstack/react-query'
import { api } from '@/core/api/client'
import { fechaCorta } from '@/core/utils/fecha'
import type { EventoDetalle } from '@/libs/api-client/calendario'
import { invalidarCalendario } from '@/libs/api-client/invalidaciones'
import { TIPO, textoSemanal } from './presentacion'
import { moverDia, nombreLargo } from './semana'
import type { EventoConTarea } from './tarea'

/*
 * Contrato de "reprogramar" (`POST /calendario/eventos/{id}/reprogramar`), escrito a mano en este único archivo porque el
 * cliente generado todavía no lo trae. Los campos nuevos son opcionales: con un servidor anterior no se mueve nada.
 */
export type MotivoNoSeMueve = 'SinPermiso' | 'Hecha' | 'EnViaje' | 'Automatico'

export interface ViajeDeLaTarea {
  hojaDeRutaId: string
  codigo: string
}

export type EventoMovible = EventoConTarea & {
  fechaOriginal?: string | null
  puedeMover?: boolean
  motivoNoSeMueve?: MotivoNoSeMueve | null
  viaje?: ViajeDeLaTarea | null
}

export type DetalleMovible = EventoDetalle & { puedeReprogramar?: boolean }

export interface Reprogramacion {
  id: string
  fecha: string
  /** "HH:mm", o vacía: todo el día. */
  hora: string
  motivo?: string
  fechaOriginal: string
  deshacer?: string
}

/** Sin cola: `networkMode: 'always'` hace que sin señal falle en el momento, y nada se toca hasta que el servidor confirma. */
export function useReprogramar() {
  const qc = useQueryClient()
  return useMutation({
    networkMode: 'always',
    mutationFn: ({ id, ...body }: Reprogramacion) =>
      api.post<{ id: string; deshacer: string }>(`/api/v1/Calendario/eventos/${id}/reprogramar`, body),
    onSuccess: () => invalidarCalendario(qc),
  })
}

/** El día original de la ocurrencia: no cambia al reprogramarla. */
export const ocurrenciaDe = (e: EventoMovible) =>
  e.fechaOriginal ?? /:(\d{4}-\d{2}-\d{2})$/.exec(e.clave)?.[1] ?? e.fecha

export const horaParaEnviar = (hora: string | null | undefined) => (hora ?? '').slice(0, 5)

/** El viaje que un 409 `TareaEnUnViaje` adjunta. Se reconoce por la forma: el código puede no estar en este build. */
export function viajeDelError(e: unknown): ViajeDeLaTarea | null {
  const err = e as { status?: number; data?: Partial<ViajeDeLaTarea> } | null
  const d = err?.data
  return err?.status === 409 && d?.hojaDeRutaId && d.codigo ? { hojaDeRutaId: d.hojaDeRutaId, codigo: d.codigo } : null
}

/** "martes 22 de diciembre". */
export const diaEnPalabras = (fecha: string) => nombreLargo(moverDia(fecha, 0)).toLowerCase()

/** "Tarea · mar 22 de diciembre, 10:00". */
export function subtituloDe(e: EventoMovible): string {
  const d = moverDia(e.fecha, 0)
  const dia = `${d.corto}${nombreLargo(d).slice(d.largo.length)}`
  const hora = horaParaEnviar(e.hora)
  return `${e.tipoTarea ? 'Tarea' : (TIPO[e.tipo] ?? e.tipo)} · ${dia}${hora ? `, ${hora}` : ''}`
}

/** "Quedó para el vie 25/12 a las 10:00." */
export const textoDeMovido = (fecha: string, hora: string) =>
  `Quedó para el ${fechaCorta(fecha, 'semanaDiaMes')}${hora ? ` a las ${hora}` : ', todo el día'}.`

const FRASE = { Mensual: ['todos los meses', 'meses'], Anual: ['todos los años', 'años'] } as const

/** "Se repite todos los meses: se mueve solo esta vez." */
export function avisoDeRepeticion(r: NonNullable<EventoDetalle['recurrencia']>): string {
  const n = r.intervalo ?? 1
  let frase: string
  if (r.frecuencia === 'Semanal') frase = textoSemanal(r.diasSemana ?? [])
  else if (r.frecuencia === 'CadaNDias') frase = `Se repite cada ${n} días`
  else if (r.frecuencia === 'CadaNMeses') frase = `Se repite cada ${n} meses`
  else frase = `Se repite ${n > 1 ? `cada ${n} ${FRASE[r.frecuencia][1]}` : FRASE[r.frecuencia][0]}`
  return `${frase}: se mueve solo esta vez.`
}
