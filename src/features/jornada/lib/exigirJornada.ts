import { useAuthStore } from '@/features/auth/store/auth.store'
import { leerJornada } from './estadoJornada'
import { useUiJornada } from './uiJornada'

/** Si a quien está en sesión le falta iniciar la jornada para vender o cobrar (S1). Con la duda, no falta: se trabaja. */
export function faltaJornada(): boolean {
  const { requiere, jornada } = leerJornada(useAuthStore.getState().user?.id)
  return requiere && !jornada
}

/**
 * Para el botón que confirma una venta o un cobro: true si puede seguir; si no, muestra la hoja para iniciar la jornada.
 * Va solo donde nace la operación, nunca en el envío de lo que quedó guardado sin señal.
 */
export function exigirJornada(): boolean {
  if (!faltaJornada()) return true
  useUiJornada.getState().mostrarHoja(true)
  return false
}
