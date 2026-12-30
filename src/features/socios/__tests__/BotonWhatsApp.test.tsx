import React from 'react'
import { Linking } from 'react-native'
import { fireEvent, render, screen } from '@testing-library/react-native'
import { MessageCircle } from 'lucide-react-native'
import { themeColors } from '@/libs/theme'
import { conTema, estilo, TEMAS } from '@/core/ui/fw/__testing__/tema'
import { BotonWhatsApp } from '../components/BotonWhatsApp'

describe.each(TEMAS)('BotonWhatsApp (%s)', (modo) => {
  const abrir = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined)
  const sinTelefono = jest.fn()
  beforeEach(() => { conTema(modo); jest.clearAllMocks() })

  it('con teléfono abre WhatsApp a un toque', async () => {
    await render(<BotonWhatsApp telefono="223 555-0142" nombre="Don Julio" onSinTelefono={sinTelefono} />)
    await fireEvent.press(screen.getByRole('button', { name: 'WhatsApp a Don Julio' }))
    expect(abrir).toHaveBeenCalledWith('https://wa.me/542235550142')
    expect(sinTelefono).not.toHaveBeenCalled()
  })

  it.each([null, undefined, '', 's/n'])('sin teléfono (%p) queda gris y al tocarlo avisa', async (telefono) => {
    await render(<BotonWhatsApp telefono={telefono} nombre="Don Julio" onSinTelefono={sinTelefono} />)
    const boton = screen.getByRole('button', { name: 'WhatsApp a Don Julio, sin teléfono' })
    expect(screen.UNSAFE_getByType(MessageCircle).props.color).toBe(themeColors[modo].textSecondary)
    await fireEvent.press(boton)
    expect(sinTelefono).toHaveBeenCalledTimes(1)
    expect(abrir).not.toHaveBeenCalled()
  })

  it('el área táctil no baja de 44', async () => {
    await render(<BotonWhatsApp telefono="1" nombre="x" onSinTelefono={sinTelefono} />)
    const s = estilo(screen.getByRole('button'))
    expect(s.width).toBeGreaterThanOrEqual(44)
    expect(s.height).toBeGreaterThanOrEqual(44)
  })
})
