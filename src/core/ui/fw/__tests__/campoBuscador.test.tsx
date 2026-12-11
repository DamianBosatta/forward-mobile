import React from 'react'
import { StyleSheet, Text } from 'react-native'
import { fireEvent, render, screen } from '@testing-library/react-native'
import { useThemeStore } from '@/libs/theme'
import { CampoBuscador, Field } from '..'

describe.each(['light', 'dark'] as const)('CampoBuscador, tema %s', (modo) => {
  beforeEach(() => {
    useThemeStore.setState({ mode: modo })
  })
  const campo = (value: string, onChangeText = jest.fn()) =>
    render(<CampoBuscador value={value} onChangeText={onChangeText} label="Buscar cliente" placeholder="Dirección" />)

  it('con `inicio` reemplaza a la lupa (la flecha de volver del buscador compacto)', () => {
    render(
      <CampoBuscador value="" onChangeText={jest.fn()} label="Buscar" placeholder="Producto" inicio={<Text>volver</Text>} />,
    )
    expect(screen.getByText('volver')).toBeTruthy()
  })

  it('sin texto no muestra la "X"', () => {
    campo('')
    expect(screen.queryByLabelText('Limpiar búsqueda')).toBeNull()
  })

  it('con texto muestra la "X" como botón de 44 pt y al tocarla limpia', () => {
    const onChangeText = jest.fn()
    campo('lavandina', onChangeText)
    const x = screen.getByRole('button', { name: 'Limpiar búsqueda' })
    const estilo = StyleSheet.flatten(x.props.style)
    expect(estilo.width).toBeGreaterThanOrEqual(44)
    expect(estilo.height).toBeGreaterThanOrEqual(44)
    fireEvent.press(x)
    expect(onChangeText).toHaveBeenCalledWith('')
  })

  it('el campo sigue escribiendo por onChangeText', () => {
    const onChangeText = jest.fn()
    campo('', onChangeText)
    fireEvent.changeText(screen.getByLabelText('Buscar cliente'), 'ab')
    expect(onChangeText).toHaveBeenCalledWith('ab')
  })
})

describe('Field limpiable', () => {
  it('muestra la "X" solo con texto y limpia al tocarla', () => {
    const onChangeText = jest.fn()
    const { rerender } = render(<Field label="Buscar fragancia" value="" onChangeText={onChangeText} limpiable />)
    expect(screen.queryByLabelText('Limpiar búsqueda')).toBeNull()
    rerender(<Field label="Buscar fragancia" value="rosa" onChangeText={onChangeText} limpiable />)
    fireEvent.press(screen.getByRole('button', { name: 'Limpiar búsqueda' }))
    expect(onChangeText).toHaveBeenCalledWith('')
  })

  it('sin la opción no hay "X"', () => {
    render(<Field label="Nombre" value="rosa" onChangeText={jest.fn()} />)
    expect(screen.queryByLabelText('Limpiar búsqueda')).toBeNull()
  })
})
