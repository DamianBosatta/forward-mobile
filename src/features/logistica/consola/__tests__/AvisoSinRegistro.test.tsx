import React from 'react'
import { fireEvent, render, screen } from '@testing-library/react-native'
import { Linking } from 'react-native'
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

  it.each([
    ['denegado', /La app no tiene permiso para usar tu ubicación\./],
    ['denegadoEnEsteViaje', /este viaje sigue sin registrarse/],
  ] as const)('with the app permission denied (%s) it says so and opens the app settings', (permiso, texto) => {
    const abrir = jest.spyOn(Linking, 'openSettings').mockResolvedValue()
    render(<AvisoSinRegistro permiso={permiso} alReintentar={jest.fn()} />)
    expect(screen.getByText(texto)).toBeTruthy()
    expect(screen.queryByText(/Prendé la ubicación del teléfono/)).toBeNull()
    expect(screen.queryByText('Reintentar')).toBeNull()
    fireEvent.press(screen.getByText('Abrir la configuración'))
    expect(abrir).toHaveBeenCalledTimes(1)
    abrir.mockRestore()
  })
})
