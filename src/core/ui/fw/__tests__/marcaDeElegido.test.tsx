import React from 'react'
import { StyleSheet } from 'react-native'
import { render, screen } from '@testing-library/react-native'
import { themeColors, useThemeStore } from '@/libs/theme'
import { DrawerItem, FiltroChip, OptionCard } from '..'

describe.each(['light', 'dark'] as const)('marca de elegido: relleno suave, contorno y texto teal (%s)', (modo) => {
  const c = themeColors[modo]
  const elegido = { backgroundColor: c.brandSoft, borderColor: c.brand }
  const estiloDe = (rol: 'radio' | 'button') => StyleSheet.flatten(screen.getByRole(rol).props.style)
  const colorDe = (texto: string) => StyleSheet.flatten(screen.getByText(texto).props.style).color
  beforeEach(() => useThemeStore.setState({ mode: modo }))

  it('OptionCard elegida', () => {
    render(<OptionCard label="Retiro" selected onPress={jest.fn()} />)
    expect(estiloDe('radio')).toMatchObject(elegido)
    expect(colorDe('Retiro')).toBe(c.brandInk)
  })

  it.each([false, true])('FiltroChip activo (oscuro=%s)', (oscuro) => {
    render(<FiltroChip label="Hoy" activo oscuro={oscuro} onPress={jest.fn()} />)
    expect(estiloDe('button')).toMatchObject(elegido)
    expect(colorDe('Hoy')).toBe(c.brandInk)
  })

  it.each([false, true])('DrawerItem activo (tablet=%s)', (tablet) => {
    render(<DrawerItem label="Ventas" activa oscuro={tablet} onPress={jest.fn()} />)
    expect(estiloDe('button')).toMatchObject(elegido)
    expect(colorDe('Ventas')).toBe(c.brandInk)
  })
})
