import type { RangoDeDias, TipoCuentaSocio } from './types'

export const cuentasKeys = {
  all: ['cuentas-corrientes'] as const,
  lists: () => [...cuentasKeys.all, 'list'] as const,
  propias: (activo?: boolean) => [...cuentasKeys.lists(), 'propias', activo] as const,
  movimientos: (id: string, rango?: RangoDeDias) => [...cuentasKeys.all, 'detail', id, 'movimientos', rango ?? null] as const,
  movimientosSocio: (socioId: string, cuenta: 'ambas' | TipoCuentaSocio, rango?: RangoDeDias) =>
    [...cuentasKeys.all, 'socio', socioId, 'movimientos', cuenta, rango ?? null] as const,
  deudasResumen: () => [...cuentasKeys.all, 'deudas', 'resumen'] as const,
  estadoSocio: (socioId: string) => [...cuentasKeys.all, 'estado-cuenta', socioId] as const,
}
