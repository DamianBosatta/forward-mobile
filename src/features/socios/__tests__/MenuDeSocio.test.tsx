import React from 'react'
import { act, fireEvent, render, screen } from '@testing-library/react-native'
import { Phone } from 'lucide-react-native'
import { conTema, TEMAS } from '@/core/ui/fw/__testing__/tema'
import { MODAL_FADE_MS } from '@/features/catalogo/components/GenerandoCatalogoModal'
import { MenuDeSocio } from '../components/MenuDeSocio'

describe.each(TEMAS)('MenuDeSocio (%s)', (modo) => {
  beforeEach(() => conTema(modo))

  it('muestra el encabezado y las opciones que le pasan; al elegir cierra y recién después actúa', async () => {
    jest.useFakeTimers()
    const onClose = jest.fn()
    const llamar = jest.fn()
    await render(
      <MenuDeSocio visible onClose={onClose} titulo="Av. Los Aromos 3200" subtitulo="Don Julio"
        opciones={[{ clave: 'llamar', icono: Phone, label: 'Llamar', detalle: '223 555-0142', onPress: llamar }]} />,
    )
    expect(screen.getByText('Av. Los Aromos 3200')).toBeTruthy()
    expect(screen.getByText('Don Julio')).toBeTruthy()
    const opcion = screen.getByRole('button', { name: 'Llamar, 223 555-0142' })
    await fireEvent.press(opcion)
    await fireEvent.press(opcion)
    expect(onClose).toHaveBeenCalledTimes(1)
    expect(llamar).not.toHaveBeenCalled()
    await act(async () => { jest.advanceTimersByTime(MODAL_FADE_MS + 50) })
    expect(llamar).toHaveBeenCalledTimes(1)
    jest.useRealTimers()
  })
})
