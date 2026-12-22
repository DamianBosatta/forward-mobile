import { useMutation, useQueryClient } from '@tanstack/react-query'
import { api } from '@/core/api/client'
import { esError } from '@/core/api/errores'
import { fechaCorta } from '@/core/utils/fecha'
import type { EventoCalendario, EventoDetalle } from '@/libs/api-client/calendario'
import type { components } from '@/libs/api-client/generated/schema'
import { invalidarCalendario } from '@/libs/api-client/invalidaciones'
import { TIPO, textoSemanal } from './presentacion'
import { horaDeEvento } from './resumen'
import { moverDia, nombreLargo } from './semana'

export type ViajeDeLaTarea = components['schemas']['ViajeDeLaTareaDto']

/** El cuerpo de "reprogramar", con lo que este formulario siempre manda. `hora` vacía: todo el día. */
export type Reprogramacion = components['schemas']['ReprogramarTareaCommand'] & { id: string; hora: string; fechaOriginal: string }

/** Sin cola: `networkMode: 'always'` hace que sin señal falle en el momento, y nada se toca hasta que el servidor confirma. */
export function useReprogramar() {
  const qc = useQueryClient()
  return useMutation({
    networkMode: 'always',
    mutationFn: ({ id, ...body }: Reprogramacion) =>
      api.post<components['schemas']['EventoReprogramadoDto']>(`/api/v1/Calendario/eventos/${id}/reprogramar`, body),
    onSuccess: () => invalidarCalendario(qc),
  })
}

/** El día original de la ocurrencia: no cambia al reprogramarla. */
export const ocurrenciaDe = (e: EventoCalendario) =>
  e.fechaOriginal ?? /:(\d{4}-\d{2}-\d{2})$/.exec(e.clave)?.[1] ?? e.fecha

/** El viaje que un 409 `TareaEnUnViaje` adjunta. */
export const viajeDelError = (e: unknown): ViajeDeLaTarea | null =>
  esError(e, 'TareaEnUnViaje') ? ((e.data as ViajeDeLaTarea | undefined) ?? null) : null

/** "martes 22 de diciembre". */
export const diaEnPalabras = (fecha: string) => nombreLargo(moverDia(fecha, 0)).toLowerCase()

/** "Tarea · mar 22 de diciembre, 10:00". */
export function subtituloDe(e: EventoCalendario): string {
  const d = moverDia(e.fecha, 0)
  const dia = `${d.corto}${nombreLargo(d).slice(d.largo.length)}`
  const hora = horaDeEvento(e)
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
