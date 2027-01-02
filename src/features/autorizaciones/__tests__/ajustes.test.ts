import { leerAjustes, type LineaEditable } from '../lib/ajustes'

const linea: LineaEditable = { id: 'l1', productoNombre: 'Aceite', cantidad: 2000 }
const leer = (texto: string) => leerAjustes([linea], { l1: texto })

describe('cantidad nueva al autorizar: miles con punto, decimales con coma (MF-02)', () => {
  it.each([
    ['1.500', 1500],
    ['1.500,50', 1500.5],
    ['1500', 1500],
    ['1500,5', 1500.5],
    ['2.5', 2.5],
    ['2,5', 2.5],
    [',5', 0.5],
    ['0', 0],
  ])('"%s" es %p', (texto, cantidad) => {
    const r = leer(texto)
    expect(r.errores).toEqual({})
    expect(r.ajustes).toEqual([expect.objectContaining({ cantidadNueva: cantidad })])
  })

  it('vacío no cambia nada', () => {
    expect(leer('')).toMatchObject({ ajustes: [], errores: {} })
  })

  it.each(['-5', 'dos', '1,2,3'])('"%s" no es un número', (texto) => {
    expect(leer(texto).errores).toEqual({ l1: 'Escribí un número, por ejemplo 9 o 2,5.' })
  })
})
