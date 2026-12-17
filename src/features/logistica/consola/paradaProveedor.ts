/** Supplier stop of the route (T13/S20): types come from the contract. */
import type { components } from '@/libs/api-client/generated/schema'

/** Responses carry the state as a number: 1 Pendiente, 2 Hecha, 3 NoHecha. */
export const PARADA_PROVEEDOR_PENDIENTE = 1
export const PARADA_PROVEEDOR_HECHA = 2
export const PARADA_PROVEEDOR_NO_HECHA = 3

/** What the driver has to do there: 1 Retirar, 2 Pagar, 3 Otro. */
export const TAREA_PROVEEDOR_RETIRAR = 1
export const TAREA_PROVEEDOR_PAGAR = 2
export const TAREA_PROVEEDOR_OTRO = 3

export type ParadaProveedor = components['schemas']['ParadaProveedorDto']

/**
 * Supplier stops of a route, in route order. An old trip (without the field) returns `undefined`: the console
 * looks and works as before.
 */
export function paradasProveedorDe(hoja: unknown): ParadaProveedor[] | undefined {
  const lista = (hoja as { paradasProveedor?: unknown } | null | undefined)?.paradasProveedor
  if (!Array.isArray(lista)) return undefined
  return (lista as ParadaProveedor[]).filter((p) => typeof p?.id === 'string').sort((a, b) => a.orden - b.orden)
}

/** `POST hojas-ruta/{id}/paradas-proveedor/{paradaProveedorId}/hecha`. The same key repeated returns what is registered. */
export interface CuerpoParadaProveedorHecha {
  claveIdempotencia: string
}

/** One key per stop: a retry or a second tap sends the same one, so the server resolves the stop once. */
export const claveParadaProveedorHecha = (paradaProveedorId: string) => `proveedor-hecha:${paradaProveedorId}`

/** The task in words ("Retirar mercadería", "Pagar", "Otro"). The server already sends the text; this is the fallback. */
export function tareaDeProveedor(p: ParadaProveedor): string {
  if (p.tarea === TAREA_PROVEEDOR_RETIRAR) return 'Retirar mercadería'
  if (p.tarea === TAREA_PROVEEDOR_PAGAR) return 'Pagar'
  return p.textoTarea?.trim() ? 'Otro' : (p.tareaTexto || 'Otro')
}

/**
 * Reminder of a "Pagar" stop: the amount typed in the armado. It is a reminder, the app registers no payment.
 * `null` when the stop is not a "Pagar" or has no amount.
 */
export const montoAPagar = (p: ParadaProveedor): number | null =>
  p.tarea === TAREA_PROVEEDOR_PAGAR && p.montoRecordatorio != null ? p.montoRecordatorio : null
