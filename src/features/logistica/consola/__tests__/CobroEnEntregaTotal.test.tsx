import React from 'react'
import { StyleSheet } from 'react-native'
import { render, screen, within } from '@testing-library/react-native'
import { maxFontScale, useThemeStore } from '@/libs/theme'
import { CobroEnEntrega } from '../CobroEnEntrega'

const props = { medios: [], mediosError: false, lineas: [], onLineas: jest.fn(), onSubiendo: jest.fn() }

describe('CobroEnEntrega: the total with the previous debt is never cut (MV-10, audit 11)', () => {
  it('the label gives way and stops growing; the amount stays on one line and shrinks to fit', () => {
    render(<CobroEnEntrega {...props} aCobrar={500} deudaAnterior={1_234_567.89} />)
    const total = within(screen.getByLabelText('Total'))

    const rotulo = total.getByText('Total con la deuda anterior')
    expect(StyleSheet.flatten(rotulo.props.style).flexShrink).toBe(1)
    expect(rotulo.props.maxFontSizeMultiplier).toBe(maxFontScale)

    const importe = total.getByText('$ 1.235.067,89')
    expect(importe.props.numberOfLines).toBe(1)
    expect(importe.props.adjustsFontSizeToFit).toBe(true)
  })
})

describe.each(['light', 'dark'] as const)('CobroEnEntrega: lo que el cliente ya pagó al chofer (tema %s)', (modo) => {
  beforeEach(() => useThemeStore.setState({ mode: modo }))

  it('lo avisa sin tocar la deuda anterior ni el total', () => {
    render(<CobroEnEntrega {...props} aCobrar={500} deudaAnterior={1000} pagadoSinRendir={300} />)
    expect(screen.getByText('Ya pagó $ 300,00 al chofer, falta rendir')).toBeTruthy()
    expect(screen.getByText('$ 1.000,00')).toBeTruthy()
    expect(within(screen.getByLabelText('Total')).getByText('$ 1.500,00')).toBeTruthy()
  })

  it.each([[null], [undefined], [0]])('con %p no dice nada (backend viejo o cola guardada)', (monto) => {
    render(<CobroEnEntrega {...props} aCobrar={500} deudaAnterior={1000} pagadoSinRendir={monto} />)
    expect(screen.queryByText(/al chofer/)).toBeNull()
  })
})
