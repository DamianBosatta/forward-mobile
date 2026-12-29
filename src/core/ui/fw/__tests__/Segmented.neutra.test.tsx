import React from 'react'
import { render, screen } from '@testing-library/react-native'
import { radii, themeColors } from '@/libs/theme'
import { TEMAS, conTema, estilo } from '../__testing__/tema'
import { Segmented } from '../Segmented'

afterEach(() => conTema('light'))

describe.each(TEMAS)('Segmented, neutral look (%s)', (tema) => {
  const c = themeColors[tema]
  beforeEach(() => conTema(tema))
  const pintar = () => render(<Segmented accessibilityLabel="Tema" options={[{ value: 'a', label: 'Claro' }, { value: 'b', label: 'Oscuro' }]} value="a" onChange={jest.fn()} />)

  it('each option is a 48 high pill; the chosen one is filled with elegidoFill', () => {
    pintar()
    const elegida = screen.getByRole('radio', { name: 'Claro' })
    const otra = screen.getByRole('radio', { name: 'Oscuro' })
    for (const op of [elegida, otra]) expect(estilo(op)).toMatchObject({ minHeight: 48, borderRadius: radii.pastilla, borderWidth: 0 })
    expect(estilo(elegida).backgroundColor).toBe(c.elegidoFill)
    expect(estilo(otra).backgroundColor).toBe(c.surfaceAlt)
    expect(estilo(screen.getByText('Claro')).color).toBe(c.onElegido)
    expect(estilo(screen.getByText('Oscuro')).color).toBe(c.text)
  })

  it('the group has no box of its own, only the 8 gap between pills', () => {
    pintar()
    const grupo = estilo(screen.getByLabelText('Tema'))
    expect(grupo.backgroundColor).toBeUndefined()
    expect(grupo.padding).toBeUndefined()
    expect(grupo.gap).toBe(8)
  })
})
