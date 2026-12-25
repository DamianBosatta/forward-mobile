type Limpieza = () => void | Promise<void>

const limpiezas: Limpieza[] = []

/**
 * A feature that keeps data of the person on the phone registers here how to delete it at logout: core cannot import
 * features. Register at module scope, in the file of the store, and import that file from `app/_layout.tsx`: a cleanup
 * nobody loaded does not run, and the next person would inherit that data
 * (`__tests__/cierreDeSesionDesdeLaEntrada.test.ts` covers it).
 */
export function registrarLimpiezaDeSesion(limpieza: Limpieza): void {
  limpiezas.push(limpieza)
}

/** In the order they registered. Only `cerrarSesion.ts` runs them. */
export const limpiezasDeSesion = (): readonly Limpieza[] => limpiezas
