import React from 'react'
import { render, screen } from '@testing-library/react-native'
import { radii, themeColors } from '@/libs/theme'
import { TEMAS, conTema, cajaDe } from '@/core/ui/fw/__testing__/tema'
import { CampoBusqueda } from '../components/CampoBusqueda'

afterEach(() => conTema('light'))

describe.each(TEMAS)('CampoBusqueda, dirección C (%s)', (tema) => {
  it('el buscador es un rectángulo redondeado con el borde de los campos', () => {
    conTema(tema)
    render(<CampoBusqueda value="" onChangeText={jest.fn()} />)
    expect(cajaDe(screen.getByLabelText('Buscar por código o nombre'))).toMatchObject({ borderRadius: radii.campo, borderWidth: 1, borderColor: themeColors[tema].borderStrong })
  })
})
