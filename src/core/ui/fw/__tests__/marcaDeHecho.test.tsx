import React from 'react'
import { render, screen } from '@testing-library/react-native'
import { themeColors } from '@/libs/theme'
import { marcaDeHecho } from '../marcaDeHecho'
import { Button } from '../Button'
import { TEMAS, conTema, estilo } from '../__testing__/tema'
import { contraste } from '../__testing__/contraste'

afterEach(() => conTema('light'))

describe.each(TEMAS)('lo ya hecho, tema %s (S8)', (tema) => {
  beforeEach(() => conTema(tema))
  const c = themeColors[tema]

  it('va en el verde de "bien", nunca en el de los botones, y se lee con contraste AA', () => {
    const { fondo, tinta } = marcaDeHecho(c)
    expect(fondo).toBe(c.success)
    expect(fondo).not.toBe(c.primaryBg)
    expect(contraste(tinta, fondo)).toBeGreaterThanOrEqual(4.5)
  })

  it('el botón "listo" usa esa marca', () => {
    render(<Button label="Entregué todo" variant="listo" onPress={jest.fn()} />)
    expect(estilo(screen.getByRole('button', { name: 'Entregué todo' })).backgroundColor).toBe(c.success)
    expect(estilo(screen.getByText('Entregué todo')).color).toBe(c.onState)
  })

  it.each([
    ['primario', c.primaryBg, c.primaryFg],
    ['secundario', c.surface, c.text],
    ['peligro', c.dangerFill, c.onState],
  ] as const)('el botón "%s" no cambia', (variant, fondo, texto) => {
    render(<Button label="x" variant={variant} onPress={jest.fn()} />)
    expect(estilo(screen.getByRole('button', { name: 'x' })).backgroundColor).toBe(fondo)
    expect(estilo(screen.getByText('x')).color).toBe(texto)
  })
})
