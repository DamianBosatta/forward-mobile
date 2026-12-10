import { useSyncExternalStore } from 'react'

/** La única fuente de "señal débil". La escribe `vigilarSenal`; las pantallas solo la leen. */
let debil = false
const oyentes = new Set<() => void>()

export const haySenalDebil = () => debil

export function ponerSenalDebil(valor: boolean) {
  if (debil === valor) return
  debil = valor
  oyentes.forEach((avisar) => avisar())
}

function suscribir(avisar: () => void) {
  oyentes.add(avisar)
  return () => { oyentes.delete(avisar) }
}

/** El teléfono dice que hay red, pero ni las lecturas ni el servidor contestan. */
export function useSenalDebil(): boolean {
  return useSyncExternalStore(suscribir, haySenalDebil)
}
