import { useFiltroPersistente } from '@/core/hooks/useFiltroPersistente'

/** El orden "mayor deuda primero". Lo aplica el servidor. */
export const ORDEN_POR_SALDO = { ordenarPor: 'Saldo', desc: true } as const

export interface EleccionPorSaldo {
  activo: boolean
  onCambio: (activo: boolean) => void
}

/**
 * Una opción de la cartera que depende de ver los saldos (ordenar o filtrar por deuda). `saldoALaVista` es que el
 * servidor mande `saldoTotal` en la lista SIN filtros: así la opción no se esconde sola al elegirla. Sin eso no se
 * ofrece (`null`) y una elección guardada no se aplica.
 */
export function useEleccionPorSaldo(clave: string, saldoALaVista: boolean): EleccionPorSaldo | null {
  const [elegido, setElegido] = useFiltroPersistente(clave, false)
  return saldoALaVista ? { activo: elegido, onCambio: setElegido } : null
}
