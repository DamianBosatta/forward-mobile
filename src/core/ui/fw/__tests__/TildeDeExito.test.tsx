import React from 'react'
import { render, screen } from '@testing-library/react-native'
import { themeColors } from '@/libs/theme'
import { conTema, estilo, TEMAS } from '../__testing__/tema'
import { TildeDeExito } from '../TildeDeExito'

describe.each(TEMAS)('TildeDeExito (%s)', (tema) => {
  const c = themeColors[tema]
  beforeEach(() => conTema(tema))

  it('el tilde de "quedó guardado" es el círculo verde de "hecho" con tilde negra, no el verde de los botones', () => {
    render(<TildeDeExito testID="tilde" />)
    const circulo = screen.getByTestId('tilde', { includeHiddenElements: true })
    expect(estilo(circulo).backgroundColor).toBe(c.hechoFill)
    expect(circulo.findAll((n) => n.props.color === c.onHecho).length).toBeGreaterThan(0)
  })
})
