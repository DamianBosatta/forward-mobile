import React from 'react'
import { PixelRatio, StyleSheet } from 'react-native'
import { render, screen, within } from '@testing-library/react-native'
import { maxFontScale } from '@/libs/theme'
import { TEMAS, conTema } from '@/core/ui/fw/__testing__/tema'
import { CobroEnEntrega } from '../CobroEnEntrega'

/**
 * MV-11 (audit 10): "Total con la deuda anterior" is a label and an amount on one row. With a big system font the row
 * must not push the amount off the screen: the label wraps (flexShrink + capped scale) and the amount stays on one
 * line and shrinks to fit (ParadaGrande pattern).
 */
const props = { medios: [], mediosError: false, lineas: [], onLineas: jest.fn(), onSubiendo: jest.fn(), aCobrar: 1234567.89, deudaAnterior: 9876543.21 }

afterEach(() => { jest.restoreAllMocks(); conTema('light') })

describe.each(TEMAS)('total con la deuda anterior (%s)', (tema) => {
  beforeEach(() => conTema(tema))

  describe.each([1.3, 2.0])('con la fuente del sistema al %s', (escala) => {
    beforeEach(() => { jest.spyOn(PixelRatio, 'getFontScale').mockReturnValue(escala) })

    it('el rótulo corta en líneas y el importe queda en una línea que se achica', () => {
      render(<CobroEnEntrega {...props} />)
      const total = within(screen.getByLabelText('Total'))
      const rotulo = total.getByText('Total con la deuda anterior')
      expect(StyleSheet.flatten(rotulo.props.style).flexShrink).toBe(1)
      expect(rotulo.props.maxFontSizeMultiplier).toBe(maxFontScale)
      const importe = total.getByText('$ 11.111.111,10')
      expect(importe.props.numberOfLines).toBe(1)
      expect(importe.props.adjustsFontSizeToFit).toBe(true)
      expect(importe.props.maxFontSizeMultiplier).toBe(maxFontScale)
      expect(StyleSheet.flatten(importe.props.style).flexShrink).toBe(1)
    })
  })
})
