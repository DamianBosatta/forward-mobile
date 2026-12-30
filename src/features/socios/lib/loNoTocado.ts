/** El mismo valor para la persona: los espacios de las puntas no cuentan (al guardar se recortan). Una lista se compara entera. */
export const mismoValor = (a: unknown, b: unknown) => sinEspacios(a) === sinEspacios(b)
const sinEspacios = (valor: unknown) => JSON.stringify(valor, (_clave, v: unknown) => (typeof v === 'string' ? v.trim() : v))

/**
 * Al editar, el servidor pisa con lo que llegue: un campo que la persona no cambió desde que se llenó el
 * formulario viaja como está guardado ahora, no como se cargó. Una lista cuenta como tocada entera.
 */
export function conLoNoTocado<T extends object>(cargado: T, datos: T, guardado: T): T {
  const resultado = { ...datos }
  for (const campo of Object.keys(datos) as (keyof T)[]) {
    if (mismoValor(datos[campo], cargado[campo])) resultado[campo] = guardado[campo]
  }
  return resultado
}

/** Los campos que la persona cambió y que, mientras tanto, otra dejó con un valor que no es ni el cargado ni el escrito. */
export function conflictos<T extends object>(cargado: T, datos: T, guardado: T): (keyof T)[] {
  return (Object.keys(datos) as (keyof T)[]).filter(campo =>
    !mismoValor(datos[campo], cargado[campo]) && !mismoValor(guardado[campo], cargado[campo]) && !mismoValor(guardado[campo], datos[campo]))
}

/** Con qué valor se queda cada campo en conflicto: el que cargó la persona o el que ya está guardado. */
export type Elegidos<C extends PropertyKey = string> = Partial<Record<C, 'mio' | 'guardado'>>

/** Lo elegido pasa al formulario, y lo guardado pasa a ser lo cargado: sobre lo mismo no se vuelve a preguntar. */
export function resolverConflictos<T extends object>(cargado: T, datos: T, guardado: T, elegidos: Elegidos<keyof T>): { cargado: T; datos: T } {
  const r = { cargado: { ...cargado }, datos: { ...datos } }
  for (const campo of Object.keys(elegidos) as (keyof T)[]) {
    r.cargado[campo] = guardado[campo]
    if (elegidos[campo] === 'guardado') r.datos[campo] = guardado[campo]
  }
  return r
}

/** Un dato en conflicto, ya dicho como se lee en la pantalla. */
export interface CampoEnConflicto<C extends PropertyKey = string> { campo: C; etiqueta: string; mio: string; guardado: string }

/** Los conflictos con sus textos; si los dos se leen igual no hay nada que elegir y queda lo que cargó la persona. */
export function conflictosALeer<T extends object>(cargado: T, datos: T, guardado: T, leer: { [C in keyof T]?: { etiqueta: string; texto: (d: T) => string } }): CampoEnConflicto<keyof T>[] {
  return conflictos(cargado, datos, guardado).flatMap(campo => {
    const lectura = leer[campo]
    if (!lectura) return []
    const [mio, suyo] = [lectura.texto(datos), lectura.texto(guardado)].map(t => t.trim() || 'vacío') as [string, string]
    return mio === suyo ? [] : [{ campo, etiqueta: lectura.etiqueta, mio, guardado: suyo }]
  })
}

/** Corta el guardado antes de mandarlo: `fresco` es lo que hay ahora en el servidor. */
export class OtraPersonaLoCambio<F, C extends PropertyKey> extends Error {
  constructor(readonly fresco: F, readonly campos: CampoEnConflicto<C>[]) {
    super('Otra persona cambió los mismos datos.')
    this.name = 'OtraPersonaLoCambio'
  }
}
