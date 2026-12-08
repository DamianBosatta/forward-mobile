import React from 'react'
import { fireEvent, render, screen } from '@testing-library/react-native'
import { useThemeStore } from '@/libs/theme'
import { AvisoSinRegistro } from '../AvisoSinRegistro'

describe.each(['light', 'dark'] as const)('AvisoSinRegistro (%s)', (modo) => {
  beforeEach(() => useThemeStore.setState({ mode: modo }))

  it('S4: avisa que no se registra el recorrido, dice por qué y ofrece Reintentar', () => {
    const alReintentar = jest.fn()
    render(<AvisoSinRegistro alReintentar={alReintentar} />)
    expect(screen.getByText(/No se está registrando el recorrido/)).toBeTruthy()
    expect(screen.getByText(/Prendé la ubicación del teléfono\./)).toBeTruthy()
    fireEvent.press(screen.getByText('Reintentar'))
    expect(alReintentar).toHaveBeenCalledTimes(1)
  })
})
