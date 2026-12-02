import React from 'react'
import { render, screen } from '@testing-library/react-native'
import { maxFontScale } from '@/libs/theme'
import { StatusChip } from '../StatusChip'
import { conTema } from '../__testing__/tema'

afterEach(() => conTema('light'))

describe.each(['light', 'dark'] as const)('StatusChip (tema %s)', (tema) => {
  // El chip mide 28 de alto fijo: con la fuente del sistema al 200 % el texto se cortaría si no tiene tope y una sola línea.
  it('el texto tiene tope de escala de fuente y se queda en una línea', () => {
    conTema(tema)
    render(<StatusChip estado="entregado" label="Entregado" />)
    const texto = screen.getByText('Entregado')
    expect(texto.props.maxFontSizeMultiplier).toBe(maxFontScale)
    expect(texto.props.numberOfLines).toBe(1)
  })

  it('el estado va escrito y el lector lo oye', () => {
    conTema(tema)
    render(<StatusChip estado="entregado" label="Entregado" />)
    expect(screen.getByLabelText('Estado: Entregado')).toBeTruthy()
  })
})
