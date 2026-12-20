import { textoHorario } from '@/core/utils/horario'
import type { DireccionEntrega } from '@/libs/api-client/direcciones-entrega'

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
