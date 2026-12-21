import { expandirFilas, validarFilas, horaValida, type FilaHorario } from '@/core/utils/horario'
import type { DatosDireccionEntrega } from '@/libs/api-client/direcciones-entrega'

/** Lo que el vendedor completa en la hoja "Dirección nueva". */
export interface FormDireccionNueva {
  nombre: string
  /** Calle y número, en un solo campo (como en la maqueta): viaja como `direccion`. */
  direccion: string
  localidad: string
  horario: FilaHorario[]
  telefono: string
}

export const FORM_DIRECCION_VACIO: FormDireccionNueva = { nombre: '', direccion: '', localidad: '', horario: [], telefono: '' }

export const ERRORES_DIRECCION = {
  nombre: 'Poné un nombre para reconocerla, por ejemplo Local centro.',
  direccion: 'Escribí la calle y el número.',
  localidad: 'Escribí la localidad: se usa para armar el recorrido.',
  horario: 'Revisá el horario: hay filas con errores.',
} as const

/** Errores del formulario por campo (vacío si está todo bien). Nombre, calle y localidad son obligatorios; horario y teléfono no. */
export function erroresDeDireccion(f: FormDireccionNueva): Partial<Record<keyof typeof ERRORES_DIRECCION, string>> {
  const e: Partial<Record<keyof typeof ERRORES_DIRECCION, string>> = {}
  if (!f.nombre.trim()) e.nombre = ERRORES_DIRECCION.nombre
  if (!f.direccion.trim()) e.direccion = ERRORES_DIRECCION.direccion
  if (!f.localidad.trim()) e.localidad = ERRORES_DIRECCION.localidad
  if (validarFilas(f.horario).some(Boolean)) e.horario = ERRORES_DIRECCION.horario
  return e
}

/** Cuerpo de `POST /socios-comerciales/{id}/direcciones` a partir del formulario ya validado. */
export function datosDeDireccion(f: FormDireccionNueva): DatosDireccionEntrega {
  const franjas = expandirFilas(f.horario.map((h) => ({ ...h, desde: horaValida(h.desde) ?? h.desde, hasta: horaValida(h.hasta) ?? h.hasta })))
  const telefono = f.telefono.trim()
  return {
    nombre: f.nombre.trim(),
    direccion: f.direccion.trim(),
    localidad: f.localidad.trim(),
    ...(franjas.length > 0 ? { horario: franjas } : {}),
    ...(telefono ? { telefono } : {}),
  }
}
