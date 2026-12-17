import { expandirFilas, textoHorario, validarFilas, horaValida, type FilaHorario } from '@/core/utils/horario'
import type { DatosDireccionEntrega, DireccionEntrega } from '@/libs/api-client/direcciones-entrega'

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

/**
 * La dirección con la que arranca la venta (S9): la que ya tenía la venta si sigue activa; si no, la principal.
 * `guardadaInactiva` avisa que la guardada ya no está entre las del cliente (S14: hay que elegir otra o usar la principal).
 */
export function direccionInicial(lista: readonly DireccionEntrega[], guardadaId?: string | null): { id: string | undefined; guardadaInactiva: boolean } {
  const principal = lista.find((d) => d.esPrincipal) ?? lista[0]
  if (guardadaId) {
    const vigente = lista.find((d) => d.id === guardadaId)
    if (vigente) return { id: vigente.id, guardadaInactiva: false }
    if (lista.length > 0) return { id: principal?.id, guardadaInactiva: true }
  }
  return { id: principal?.id, guardadaInactiva: false }
}

/** "Mar del Plata · Local centro", la segunda línea de cada opción. */
export const lineaDeLocalidad = (d: DireccionEntrega): string => [d.localidad, d.nombre].filter(Boolean).join(' · ')

/** El horario de recepción en texto corto ("Lun a vie 9 a 18"), o null si no cargó. */
export const textoDeHorario = (d: DireccionEntrega): string | null => textoHorario(d.horario?.map((h) => ({ dia: h.dia, desde: h.desde, hasta: h.hasta })))

export const AVISO_SIN_UBICAR = 'Esta dirección todavía no está ubicada en el mapa. Hay que ubicarla antes de armar el recorrido; igual la podés usar.'
export const AVISO_GUARDADA_INACTIVA = 'La dirección que tenía esta venta ya no está disponible. Elegí otra; si no, va a la principal.'
