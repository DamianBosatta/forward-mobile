import React from 'react'
import { StyleSheet } from 'react-native'
import { render, screen } from '@testing-library/react-native'
import { maxFontScale, themeColors, typeScale } from '@/libs/theme'
import { TotalsRow } from '../TotalsRow'
import { TEMAS, conTema } from '../__testing__/tema'

/**
 * MV-11 / MV-12 (audit 10): the label/amount row is the one shared fix for big system fonts. The label wraps under a
 * capped scale; the amount keeps one line and shrinks to fit. Callers with their own look (the teal "A cobrar hoy"
 * card of the consola) pass styles, not a second row.
 */
afterEach(() => conTema('light'))

describe.each(TEMAS)('TotalsRow con fuente grande (%s)', (tema) => {
  beforeEach(() => conTema(tema))

  it('el rótulo se achica a la línea siguiente y el importe queda en una línea que se ajusta', () => {
    render(<TotalsRow label="A cobrar hoy" importe={12345678.9} limitarFuente />)
    const rotulo = screen.getByText('A cobrar hoy')
    expect(StyleSheet.flatten(rotulo.props.style).flexShrink).toBe(1)
    expect(rotulo.props.maxFontSizeMultiplier).toBe(maxFontScale)
    const importe = screen.getByText('$ 12.345.678,90')
    expect(importe.props.numberOfLines).toBe(1)
    expect(importe.props.adjustsFontSizeToFit).toBe(true)
    expect(importe.props.maxFontSizeMultiplier).toBe(maxFontScale)
    expect(StyleSheet.flatten(importe.props.style).flexShrink).toBe(1)
  })

  it('sin limitarFuente la fila sigue la fuente del sistema, pero el importe igual queda en una línea', () => {
    render(<TotalsRow label="Total" importe={500} destacado />)
    const rotulo = screen.getByText('Total')
    const importe = screen.getByText('$ 500,00')
    expect(rotulo.props.maxFontSizeMultiplier).toBeUndefined()
    expect(importe.props.maxFontSizeMultiplier).toBeUndefined()
    expect(importe.props.numberOfLines).toBe(1)
    expect(importe.props.adjustsFontSizeToFit).toBe(true)
  })

  it('los estilos propios del llamador pisan la tipografía, pero no el ajuste de línea', () => {
    const c = themeColors[tema]
    render(
      <TotalsRow label="A cobrar hoy" importe={500} rotuloEstilo={{ ...typeScale.cuerpo, color: c.ink }} importeEstilo={{ ...typeScale.destacado, color: c.ink }} />,
    )
    const rotulo = StyleSheet.flatten(screen.getByText('A cobrar hoy').props.style)
    const importe = StyleSheet.flatten(screen.getByText('$ 500,00').props.style)
    expect(rotulo.color).toBe(c.ink)
    expect(rotulo.flexShrink).toBe(1)
    expect(importe.fontSize).toBe(typeScale.destacado.fontSize)
    expect(importe.color).toBe(c.ink)
    expect(importe.flexShrink).toBe(1)
    expect(importe.textAlign).toBe('right')
  })
})
