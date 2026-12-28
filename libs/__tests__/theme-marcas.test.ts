import { contraste } from '../../src/core/ui/fw/__testing__/contraste'
import { BORDE_ELEGIDO, fondoElegido, GROSOR_CONTORNO, marcaDeContorno, marcaDeMenu, marcaDePastilla, radii, themeColors } from '../theme'

// Estética nueva (2026-12-28, maqueta 06): radios propios y una marca de "elegido" por grupo de controles.

it.each([
  ['tarjetaPlana', 12],
  ['botonRecto', 8],
  ['entradaDeTexto', 8],
  ['hojaSuperior', 16],
  ['ventana', 12],
  ['contorno', 12],
  ['itemDeMenu', 8],
] as const)('radio %s: %i', (clave, valor) => {
  expect(radii[clave]).toBe(valor)
})

it('el contorno de lo elegido mide 2', () => {
  expect(GROSOR_CONTORNO).toBe(2)
})

describe.each(['light', 'dark'] as const)('marcas de elegido (%s)', (modo) => {
  const c = themeColors[modo]

  it('pestaña o filtro elegido: relleno negro o blanco, su texto, sin borde, y se lee', () => {
    const marca = marcaDePastilla(c, true)
    expect(marca).toEqual({ caja: { backgroundColor: c.elegidoFill, borderWidth: 0 }, texto: c.onElegido })
    expect(contraste(marca.texto, marca.caja.backgroundColor)).toBeGreaterThanOrEqual(4.5)
  })

  it('pestaña o filtro sin elegir: relleno suave, texto común, sin borde, y se lee', () => {
    const marca = marcaDePastilla(c, false)
    expect(marca).toEqual({ caja: { backgroundColor: c.surfaceAlt, borderWidth: 0 }, texto: c.text })
    expect(contraste(marca.texto, marca.caja.backgroundColor)).toBeGreaterThanOrEqual(4.5)
  })

  it('fila, tarjeta u opción elegida: contorno de 2 en el color del texto, sin relleno', () => {
    expect(marcaDeContorno(c, true)).toEqual({ borderWidth: 2, borderColor: c.text, backgroundColor: 'transparent' })
  })

  it('sin elegir ocupa lo mismo: contorno de 2 transparente, así elegir no mueve nada', () => {
    expect(marcaDeContorno(c, false)).toEqual({ borderWidth: 2, borderColor: 'transparent', backgroundColor: 'transparent' })
  })

  it('el contorno conserva el fondo propio de la tarjeta, elegida o no', () => {
    expect(marcaDeContorno(c, true, c.surface).backgroundColor).toBe(c.surface)
    expect(marcaDeContorno(c, false, c.surface).backgroundColor).toBe(c.surface)
  })

  it('ítem del menú lateral: relleno suave si está elegido, sin borde, y el texto común se lee', () => {
    const marca = marcaDeMenu(c, true)
    expect(marca).toEqual({ backgroundColor: c.surfaceAlt, borderWidth: 0 })
    expect(contraste(c.text, marca.backgroundColor)).toBeGreaterThanOrEqual(4.5)
  })

  it('ítem del menú sin elegir: transparente y sin borde', () => {
    expect(marcaDeMenu(c, false)).toEqual({ backgroundColor: 'transparent', borderWidth: 0 })
  })

  it('la marca anterior no cambia mientras queden usos', () => {
    expect(BORDE_ELEGIDO).toBe(1.5)
    expect(fondoElegido(c, true)).toEqual({ borderWidth: 1.5, borderColor: c.brand, backgroundColor: c.brandSoft })
    expect(fondoElegido(c, false, c.surface)).toEqual({ borderWidth: 1.5, borderColor: 'transparent', backgroundColor: c.surface })
  })
})
