/**
 * Al editar, el servidor pisa con lo que llegue: un campo que la persona no cambió desde que se llenó el
 * formulario viaja como está guardado ahora, no como se cargó. Una lista cuenta como tocada entera.
 */
export function conLoNoTocado<T extends object>(cargado: T, datos: T, guardado: T): T {
  const resultado = { ...datos }
  for (const campo of Object.keys(datos) as (keyof T)[]) {
    if (JSON.stringify(datos[campo]) === JSON.stringify(cargado[campo])) resultado[campo] = guardado[campo]
  }
  return resultado
}
