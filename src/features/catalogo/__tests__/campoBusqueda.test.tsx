import React from 'react'
import { render, screen } from '@testing-library/react-native'
import { radii, themeColors } from '@/libs/theme'
import { TEMAS, conTema, cajaDe } from '@/core/ui/fw/__testing__/tema'
import { CampoBusqueda } from '../components/CampoBusqueda'

afterEach(() => conTema('light'))

describe.each(TEMAS)('CampoBusqueda (%s)', (tema) => {
  it('el buscador es una píldora de relleno suave, sin borde', () => {
    conTema(tema)
    render(<CampoBusqueda value="" onChangeText={jest.fn()} />)
    const caja = cajaDe(screen.getByLabelText('Buscar por código o nombre'))
    expect(caja).toMatchObject({ borderRadius: radii.pastilla, backgroundColor: themeColors[tema].surfaceAlt })
    expect(caja.borderWidth).toBeUndefined()
  })
})
