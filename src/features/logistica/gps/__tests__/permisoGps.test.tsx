import React from 'react'
import { fireEvent, render, screen } from '@testing-library/react-native'
import { conTema, TEMAS } from '@/core/ui/fw/__testing__/tema'
import { PermisoGps } from '../PermisoGps'

let mockAncho = 390
jest.mock('@/libs/useResponsive', () => ({
  useResponsive: () => ({ width: mockAncho, height: 800, isTablet: mockAncho >= 600, isLarge: mockAncho >= 600, scale: (n: number) => n }),
}))

const cada = TEMAS.flatMap((tema) => ([['phone', 390], ['tablet', 1024]] as const).map(([equipo, ancho]) => [tema, equipo, ancho] as const))

afterEach(() => conTema('light'))

describe.each(cada)('trip location explanation (%s, %s)', (tema, _equipo, ancho) => {
  beforeEach(() => { conTema(tema); mockAncho = ancho })

  it('says it also records with the app closed or the screen off, and that declining does not stop the trip', () => {
    const onAceptar = jest.fn()
    const onRechazar = jest.fn()
    render(<PermisoGps visible onAceptar={onAceptar} onRechazar={onRechazar} />)
    expect(screen.getByText('Mientras dure el viaje, la oficina ve por dónde va el camión, también con la app cerrada o la pantalla apagada. Si no querés, el viaje sigue igual.')).toBeTruthy()
    expect(screen.queryByText(/\d+\s*(minutos?|segundos?|min\b|seg\b)/)).toBeNull()
    fireEvent.press(screen.getByRole('button', { name: 'Activar ubicación' }))
    fireEvent.press(screen.getByRole('button', { name: 'Ahora no' }))
    expect(onAceptar).toHaveBeenCalledTimes(1)
    expect(onRechazar).toHaveBeenCalledTimes(1)
  })
})
