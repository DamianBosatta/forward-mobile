import React from 'react'
import { StyleSheet } from 'react-native'
import { render, screen, within } from '@testing-library/react-native'
import { maxFontScale } from '@/libs/theme'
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
