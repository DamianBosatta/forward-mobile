import { useAuthStore } from '@/features/auth/store/auth.store'
import { leerJornada } from './estadoJornada'
import { useUiJornada } from './uiJornada'

/**
 * Whether the person in session still has to start the jornada to take a pedido, turn a presupuesto into one, or collect
 * (S1). A presupuesto does not ask for it. When in doubt, nothing is missing: they can work.
 */
export function faltaJornada(): boolean {
  const { requiere, jornada } = leerJornada(useAuthStore.getState().user?.id)
  return requiere && !jornada
}

/**
 * For the button that confirms a pedido (also one that comes from a presupuesto) or a cobro: true if it can go on; if not,
 * it shows the sheet to start the jornada. Only where the operation is born, never when sending what was saved offline.
 */
export function exigirJornada(): boolean {
  if (!faltaJornada()) return true
  useUiJornada.getState().mostrarHoja(true)
  return false
}
