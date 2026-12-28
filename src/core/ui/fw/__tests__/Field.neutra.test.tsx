import React from 'react'
import { fireEvent, render, screen } from '@testing-library/react-native'
import { radii, themeColors } from '@/libs/theme'
import { Field } from '../index'
import { TEMAS, conTema, estilo } from '../__testing__/tema'

afterEach(() => conTema('light'))

const campo = () => screen.getByLabelText('Nombre')

describe.each(TEMAS)('Field, estética neutra (%s)', (tema) => {
  const c = themeColors[tema]
  beforeEach(() => conTema(tema))

  it('usa el radio de entrada de texto', () => {
    render(<Field label="Nombre" value="Ana" onChangeText={jest.fn()} />)
    expect(estilo(campo()).borderRadius).toBe(radii.entradaDeTexto)
  })

  // Already satisfied before this change (green from the start): pinned so the restyle keeps it.
  it('al enfocar marca 2 px en el color del texto sin cambiar de tamaño', () => {
    render(<Field label="Nombre" value="Ana" onChangeText={jest.fn()} />)
    const antes = estilo(campo())
    fireEvent(campo(), 'focus')
    const despues = estilo(campo())
    expect(despues).toMatchObject({ borderWidth: 2, borderColor: c.text, height: 56 })
    expect(antes.height).toBe(56)
    expect(Number(despues.paddingLeft) + Number(despues.borderWidth)).toBe(Number(antes.paddingLeft) + Number(antes.borderWidth))
    expect(Number(despues.paddingRight) + Number(despues.borderWidth)).toBe(Number(antes.paddingRight) + Number(antes.borderWidth))
  })
})
