import type { RangoDeDias } from './types'

/** Chips de la lista: pagos a proveedores, cobros de clientes o los dos. */
export type FiltroDePagos = 'proveedor' | 'cliente' | 'todos'

export const pagosKeys = {
  all: ['pagos'] as const,
  lista: (filtro: FiltroDePagos, busqueda: string, rango?: RangoDeDias) => [...pagosKeys.all, 'lista', filtro, busqueda, rango ?? null] as const,
  detalle: (id: string) => [...pagosKeys.all, 'detalle', id] as const,
}
