import type { Href } from 'expo-router'

/**
 * MA-05 (auditoría 10): la única puerta para navegar con una ruta que se arma a mano. Recibe un `Href` (con
 * `typedRoutes` activo, una ruta que no existe es un error de compilación) en lugar del `as never` que lo apagaba:
 * `router.push(ruta as never)` ya no hace falta. Una ruta dinámica va como `{ pathname, params }`.
 */
type Navegador = {
  push: (ruta: Href) => void
  replace: (ruta: Href) => void
  navigate: (ruta: Href) => void
}

export type ModoDeNavegar = 'push' | 'replace' | 'navigate'

export function irA(router: Navegador, ruta: Href, modo: ModoDeNavegar = 'push'): void {
  router[modo](ruta)
}
