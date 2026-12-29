import React from 'react'
import { StyleSheet } from 'react-native'
import { radii, themeColors, useThemeStore } from '@/libs/theme'
import { render, screen, userEvent } from '@testing-library/react-native'
import { useAuthStore } from '@/core/auth/store/auth.store'
import { DescuentoGeneralSheet } from '../components/DescuentoGeneralSheet'
import type { LineaCarrito } from '../lib/carrito'
import { producto } from '../__testing__/producto'

const linea = (over: Partial<LineaCarrito> = {}): LineaCarrito => ({ productoId: 'p1', producto: producto(), cantidad: 1, descuentoPct: 0, ...over })

beforeEach(() => useAuthStore.setState({ user: { roles: ['Vendedor'], permissions: [], maxDescuentoPorcentaje: 10 } as never }))

describe('R6 Descuento a toda la venta', () => {
  const lineas = [linea({ cantidad: 10 })]
  function abrirGeneral(valor = 0) {
    const onAplicar = jest.fn()
    render(<DescuentoGeneralSheet visible valor={valor} lineas={lineas} flete={3300} onClose={jest.fn()} onAplicar={onAplicar} />)
    return onAplicar
  }

  it('muestra cómo queda el total con el descuento y el flete, y aplica el elegido', async () => {
    const onAplicar = abrirGeneral()
    await userEvent.press(screen.getByRole('button', { name: '5 %' }))
    expect(screen.getByLabelText('Descuento 5 %: -$ 1.248,00')).toBeTruthy()
    expect(screen.getByLabelText('Total: $ 27.012,00')).toBeTruthy() // 10 × 2.496 − 5 % + flete 3.300
    await userEvent.press(screen.getByRole('button', { name: 'Aplicar' }))
    expect(onAplicar).toHaveBeenCalledWith(5)
  })

  it('ofrece 5, 10, 15 y 20, sin 0 %: sin descuento no hay ninguno elegido ni se abre "Otro"', () => {
    abrirGeneral()
    for (const name of ['5 %', '10 %', '15 %', '20 %', 'Otro porcentaje']) expect(screen.getByRole('button', { name })).not.toBeSelected()
    expect(screen.queryByText(/(^|\s)0 %/)).toBeNull()
    expect(screen.queryByLabelText('Descuento general (%)')).toBeNull()
  })

  it('el elegido se marca con contorno en color de texto, sin relleno teal', async () => {
    abrirGeneral(5)
    const c = themeColors[useThemeStore.getState().mode === 'dark' ? 'dark' : 'light']
    expect(StyleSheet.flatten(screen.getByRole('button', { name: '5 %' }).props.style)).toMatchObject({ backgroundColor: c.surfaceAlt, borderColor: c.text, borderWidth: 2, borderRadius: radii.contorno })
  })

  it('tocar de nuevo el elegido saca el descuento y se aplica 0', async () => {
    const onAplicar = abrirGeneral(5)
    await userEvent.press(screen.getByRole('button', { name: '5 %' }))
    expect(screen.getByRole('button', { name: '5 %' })).not.toBeSelected()
    await userEvent.press(screen.getByRole('button', { name: 'Aplicar' }))
    expect(onAplicar).toHaveBeenCalledWith(0)
  })

  it('"Otro" acepta cualquier valor de 0 a 100 y avisa si pasa el tope', async () => {
    const onAplicar = abrirGeneral()
    await userEvent.press(screen.getByRole('button', { name: 'Otro porcentaje' }))
    await userEvent.type(screen.getByLabelText('Descuento general (%)'), '12')
    expect(screen.getByText('Tu tope de descuento es 10 %. Con 12 % la venta va a necesitar autorización.')).toBeTruthy()
    await userEvent.press(screen.getByRole('button', { name: 'Aplicar' }))
    expect(onAplicar).toHaveBeenCalledWith(12)
  })

  it('MV-10: el campo "Otro" muestra el signo % junto al valor', async () => {
    abrirGeneral()
    expect(screen.queryByText('%')).toBeNull()
    await userEvent.press(screen.getByRole('button', { name: 'Otro porcentaje' }))
    expect(screen.getByText('%')).toBeTruthy()
  })

  it('un valor inválido no se aplica', async () => {
    abrirGeneral()
    await userEvent.press(screen.getByRole('button', { name: 'Otro porcentaje' }))
    await userEvent.type(screen.getByLabelText('Descuento general (%)'), '101')
    expect(screen.getByRole('button', { name: 'Aplicar' })).toBeDisabled()
  })

  it('arranca con el descuento vigente: uno fuera de las opciones abre "Otro" con su valor', () => {
    abrirGeneral(7)
    expect(screen.getByLabelText('Descuento general (%)').props.value).toBe('7')
  })
})
