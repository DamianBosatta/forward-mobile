import React from 'react'
import { render, screen } from '@testing-library/react-native'
import { radii, themeColors } from '@/libs/theme'
import { TEMAS, cajaDe, conTema } from '../__testing__/tema'
import { CampoBuscador } from '../CampoBuscador'

afterEach(() => conTema('light'))

describe.each(TEMAS)('CampoBuscador, neutral look (%s)', (tema) => {
  beforeEach(() => conTema(tema))

  it('draws its own box: a soft filled pill without border', () => {
    render(<CampoBuscador value="" onChangeText={jest.fn()} label="Buscar" placeholder="x" />)
    const caja = cajaDe(screen.getByLabelText('Buscar'))
    expect(caja).toMatchObject({ borderRadius: radii.pastilla, backgroundColor: themeColors[tema].surfaceAlt, minHeight: 48 })
    expect(caja.borderWidth).toBeUndefined()
  })
})
