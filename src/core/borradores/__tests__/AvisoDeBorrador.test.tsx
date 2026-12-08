import React from 'react'
import { render, screen, userEvent } from '@testing-library/react-native'
import { conTema, TEMAS } from '@/core/ui/fw/__testing__/tema'
import { AvisoDeBorrador } from '../AvisoDeBorrador'

describe.each(TEMAS)('aviso «Retomaste…» (%s)', (tema) => {
  beforeEach(() => conTema(tema))

  it('dice qué se retomó y deja descartarlo con un toque', async () => {
    const onDescartar = jest.fn()
    render(<AvisoDeBorrador que="la venta" onDescartar={onDescartar} />)
    expect(screen.getByText('Retomaste la venta que dejaste.')).toBeTruthy()
    await userEvent.press(screen.getByRole('button', { name: 'Descartar la venta' }))
    expect(onDescartar).toHaveBeenCalledTimes(1)
  })

  it('cuenta lo que se sacó al revisarlo contra lo de hoy', () => {
    render(<AvisoDeBorrador que="el cobro" cambios={['Sacamos un medio de pago que ya no está disponible.']} onDescartar={jest.fn()} />)
    expect(screen.getByText('Sacamos un medio de pago que ya no está disponible.')).toBeTruthy()
  })
})
