import React from 'react'
import { render, screen } from '@testing-library/react-native'
import { StyleSheet } from 'react-native'
import { themeColors, useThemeStore } from '@/libs/theme'
import { StatusChip } from '..'

// Regla (forward-ui "Color con significado"): el teal y el lima son marca y acción; nunca indican un estado.
describe.each(['light', 'dark'] as const)('StatusChip: confirmado y entregado usan colores de estado (tema %s)', (modo) => {
  const c = themeColors[modo]
  beforeEach(() => useThemeStore.setState({ mode: modo }))

  it.each([
    ['confirmado', 'Confirmado'],
    ['entregado', 'Entregado'],
  ] as const)('el chip %s pinta el verde de estado suave, no lima ni teal', (estado, label) => {
    render(<StatusChip estado={estado} />)
    const fondo = StyleSheet.flatten(screen.getByLabelText(`Estado: ${label}`).props.style).backgroundColor
    expect(fondo).toBe(c.chip[estado].bg)
    expect(fondo).not.toBe('#E0EB3C')
    expect(fondo).not.toBe('#00AB96')
    expect(StyleSheet.flatten(screen.getByText(label).props.style).color).toBe(c.chip[estado].text)
  })

  it('ningún chip de relleno usa el lima ni el teal de marca', () => {
    for (const { bg } of Object.values(c.chipFill)) {
      expect(['#E0EB3C', '#00AB96']).not.toContain(bg)
    }
  })

  it('los chips suaves confirmado y entregado comparten el verde de estado y no usan el teal de marca', () => {
    expect(c.chip.confirmado).toEqual(c.chip.entregado)
    expect(c.chip.confirmado.text.toUpperCase()).not.toBe('#00AB96')
  })
})
