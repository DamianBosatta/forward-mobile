/** Puntos de corte del plan §8 (Bloque 9). */
export const BREAKPOINTS = { tablet: 600, tabletLandscape: 900 } as const

/** Menú lateral fijo de la tablet (lámina TabInicio). */
export const ANCHO_MENU_FIJO = 240

/** Desde este ancho de pantalla la lista y la ficha van lado a lado. */
export const ANCHO_DOS_PANELES = BREAKPOINTS.tabletLandscape

/** El mínimo deja a la ficha 360 en la tablet más angosta: lo mismo que un teléfono chico. */
const LISTA = { minimo: 300, maximo: 420, parte: 0.4 } as const

/** Con menos que esto, dos columnas de tarjetas dentro de la ficha cortan importes y botones. */
const FICHA_EN_COLUMNAS = 560

/** Ancho de la lista en dos paneles: cede lugar a la ficha en las tablets angostas. */
export function anchoDeLista(pantalla: number): number {
  const parte = Math.round((pantalla - ANCHO_MENU_FIJO) * LISTA.parte)
  return Math.min(LISTA.maximo, Math.max(LISTA.minimo, parte))
}

/** Si a la ficha le entran Cuenta y Datos lado a lado. Cuenta el lugar que le queda, no el ancho de la pantalla. */
export function fichaEnColumnas(pantalla: number, { conLista }: { conLista: boolean }): boolean {
  if (pantalla < ANCHO_DOS_PANELES) return false
  return pantalla - ANCHO_MENU_FIJO - (conLista ? anchoDeLista(pantalla) : 0) >= FICHA_EN_COLUMNAS
}
