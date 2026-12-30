import { anchoDeLista, fichaEnColumnas } from '../paneles'

describe('reparto de la pantalla en dos paneles', () => {
  it.each([[900, 320], [1024, 320], [1194, 382], [1280, 416], [1400, 420]])('con %i de pantalla la lista mide %i', (pantalla, lista) => {
    expect(anchoDeLista(pantalla)).toBe(lista)
  })

  it.each([[899, false], [900, false], [1024, false], [1194, true], [1280, true]])('al lado de la lista, con %i la ficha va en columnas: %s', (pantalla, enColumnas) => {
    expect(fichaEnColumnas(pantalla, { conLista: true })).toBe(enColumnas)
  })

  it.each([[899, false], [900, true]])('sola en la pantalla, con %i la ficha va en columnas: %s', (pantalla, enColumnas) => {
    expect(fichaEnColumnas(pantalla, { conLista: false })).toBe(enColumnas)
  })
})
