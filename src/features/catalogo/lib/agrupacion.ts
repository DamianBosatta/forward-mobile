/** Un renglón de la lista agrupada: el encabezado de una marca con su contador, o un producto. */
export type FilaAgrupada<T> =
  | { tipo: 'marca'; key: string; marca: string; cuenta: number }
  | { tipo: 'producto'; key: string; item: T }

export const SIN_MARCA = 'Sin marca'

/**
 * Agrupa lo cargado por marca (maqueta aprobada, catálogo B): orden alfabético, "Sin marca" al final, y dentro de cada
 * marca por nombre (el servidor ordena por marca; el orden fino lo da la maqueta). El contador es de los productos cargados: con más páginas por traer crece.
 */
export function agruparPorMarca<T extends { id: string; nombre: string; marca?: string | null }>(items: readonly T[]): FilaAgrupada<T>[] {
  const grupos = new Map<string, T[]>()
  for (const item of items) {
    const marca = item.marca?.trim() || SIN_MARCA
    const g = grupos.get(marca)
    if (g) g.push(item)
    else grupos.set(marca, [item])
  }
  const marcas = [...grupos.keys()].sort((a, b) => {
    if (a === SIN_MARCA) return 1
    if (b === SIN_MARCA) return -1
    return a.localeCompare(b, 'es', { sensitivity: 'base' })
  })
  const filas: FilaAgrupada<T>[] = []
  for (const marca of marcas) {
    const g = [...(grupos.get(marca) ?? [])].sort((a, b) => a.nombre.localeCompare(b.nombre, 'es', { sensitivity: 'base', numeric: true }))
    filas.push({ tipo: 'marca', key: `marca-${marca}`, marca, cuenta: g.length })
    for (const item of g) filas.push({ tipo: 'producto', key: item.id, item })
  }
  return filas
}
