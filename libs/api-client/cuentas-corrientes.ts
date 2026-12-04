import type { TipoCuentaSocio } from './types'

/** Días calendario argentinos (YYYY-MM-DD), inclusive: lo mismo que `RangoDeDias` de la feature de cuentas. */
interface RangoDeClave {
  desde: string
  hasta: string
}

/**
 * Raíz y fábricas de las claves de las cuentas corrientes. Viven en la capa base porque `invalidaciones.ts` las
 * invalida y la capa base no depende de las features (MA-01); la feature de cuentas las re-exporta.
 */
export const cuentasKeys = {
  all: ['cuentas-corrientes'] as const,
  lists: () => [...cuentasKeys.all, 'list'] as const,
  propias: (activo?: boolean) => [...cuentasKeys.lists(), 'propias', activo] as const,
  movimientos: (id: string, rango?: RangoDeClave) => [...cuentasKeys.all, 'detail', id, 'movimientos', rango ?? null] as const,
  movimientosSocio: (socioId: string, cuenta: 'ambas' | TipoCuentaSocio, rango?: RangoDeClave) =>
    [...cuentasKeys.all, 'socio', socioId, 'movimientos', cuenta, rango ?? null] as const,
  deudasResumen: () => [...cuentasKeys.all, 'deudas', 'resumen'] as const,
  estadoSocio: (socioId: string) => [...cuentasKeys.all, 'estado-cuenta', socioId] as const,
}
