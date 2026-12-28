import React from 'react'
import { StyleSheet, Text } from 'react-native'
import { render, screen } from '@testing-library/react-native'
import { radii, themeColors, useThemeStore } from '@/libs/theme'
import { BottomSheet } from '../fw/BottomSheet'

const mockResp = jest.fn()
jest.mock('@/libs/useResponsive', () => ({ useResponsive: () => mockResp() }))

const hoja = () => {
  render(<BottomSheet visible onClose={jest.fn()} accessibilityLabel="Hoja"><Text>Contenido</Text></BottomSheet>)
  return StyleSheet.flatten(screen.getByLabelText('Hoja').props.style)
}

describe.each(['light', 'dark'] as const)('BottomSheet, estética neutra (%s)', (modo) => {
  const c = themeColors[modo]
  beforeEach(() => useThemeStore.setState({ mode: modo }))
  afterAll(() => useThemeStore.setState({ mode: 'system' }))

  it('teléfono: va en la superficie, con radio 16 solo arriba y sin sombra', () => {
    mockResp.mockReturnValue({ isLarge: false })
    const e = hoja()
    expect(e).toMatchObject({ backgroundColor: c.surface, borderTopLeftRadius: radii.hojaSuperior, borderTopRightRadius: radii.hojaSuperior, borderBottomLeftRadius: 0 })
    expect(e.elevation).toBeUndefined()
  })

  it('tablet: es una ventana centrada, con radio de ventana y sin sombra', () => {
    mockResp.mockReturnValue({ isLarge: true })
    const e = hoja()
    expect(e).toMatchObject({ backgroundColor: c.surface, borderRadius: radii.ventana, maxWidth: 600 })
    expect(e.elevation).toBeUndefined()
    expect(e.shadowOpacity).toBeUndefined()
  })
})
