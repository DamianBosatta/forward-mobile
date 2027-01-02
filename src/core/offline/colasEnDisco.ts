import { useMemo, useSyncExternalStore } from 'react'

/** Lo que una cola tiene sin mandar. Solo `salenSolas` se puede prometer: lo que quedó para revisar lo decide la persona. */
export interface SinMandar { salenSolas: number; paraRevisar: number }

/**
 * Las colas que guardan en el disco del teléfono lo que se hizo sin señal y lo mandan solas al volver. Cada una se anota acá
 * (`src/core` no puede importar de `features`) y el aviso "…acciones esperan señal" cuenta y promete solo eso (S10): lo que no
 * está en una de estas colas se pierde al cerrar la app, así que falla en el acto en vez de quedar en espera.
 */
export interface ColaEnDisco {
  /** Una sola por nombre: anotarla de nuevo reemplaza a la anterior. */
  nombre: string
  /** Avisa cada cambio. Devuelve cómo dejar de escuchar. */
  suscribir: (oyente: () => void) => () => void
  /** Lo que ese usuario tiene sin mandar en esta cola. */
  contar: (usuarioId: string) => SinMandar
  /** Pantalla que ya dice cuántas de esta cola esperan: ahí el aviso general no las repite. */
  rutaConAvisoPropio?: string
}

const colas = new Map<string, { cola: ColaEnDisco; cortar: () => void }>()
const oyentes = new Set<() => void>()
const avisar = () => oyentes.forEach((o) => o())

export function registrarColaEnDisco(cola: ColaEnDisco): void {
  colas.get(cola.nombre)?.cortar()
  colas.set(cola.nombre, { cola, cortar: cola.suscribir(avisar) })
  avisar()
}

/** Si `pathname` es esa ruta o una de adentro. */
export const esRutaDe = (pathname: string | null | undefined, ruta: string): boolean =>
  !!pathname && (pathname === ruta || pathname.startsWith(`${ruta}/`))

function suscribir(oyente: () => void): () => void {
  oyentes.add(oyente)
  return () => { oyentes.delete(oyente) }
}

/** Cuántas acciones del usuario esperan en el disco, sin las que la pantalla de `pathname` ya avisa por su cuenta. */
export function useEnviosEnEspera(usuarioId: string | undefined, pathname: string | null | undefined): number {
  return useSyncExternalStore(suscribir, () => {
    if (!usuarioId) return 0
    let total = 0
    for (const { cola } of colas.values()) {
      if (!cola.rutaConAvisoPropio || !esRutaDe(pathname, cola.rutaConAvisoPropio)) total += cola.contar(usuarioId).salenSolas
    }
    return total
  })
}

/** Lo que el usuario tiene sin mandar, por nombre de cola (para decirlo al cerrar sesión). */
export function useSinMandarPorCola(usuarioId: string | undefined): Record<string, SinMandar> {
  const texto = useSyncExternalStore(suscribir, () =>
    usuarioId ? JSON.stringify(Object.fromEntries([...colas].map(([nombre, { cola }]) => [nombre, cola.contar(usuarioId)]))) : '{}')
  return useMemo(() => JSON.parse(texto) as Record<string, SinMandar>, [texto])
}
