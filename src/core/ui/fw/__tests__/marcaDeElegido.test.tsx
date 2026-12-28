import React from 'react'
import { StyleSheet } from 'react-native'
import { render, screen } from '@testing-library/react-native'
import { marcaDeContorno, marcaDeMenu, marcaDePastilla, themeColors, useThemeStore } from '@/libs/theme'
import { DrawerItem, FiltroChip, OptionCard } from '..'

describe.each(['light', 'dark'] as const)('marca de elegido de cada pieza: contorno, pastilla o ítem de menú (%s)', (modo) => {
  const c = themeColors[modo]
  const estiloDe = (rol: 'radio' | 'button') => StyleSheet.flatten(screen.getByRole(rol).props.style)
  const colorDe = (texto: string) => StyleSheet.flatten(screen.getByText(texto).props.style).color
  beforeEach(() => useThemeStore.setState({ mode: modo }))

  it('OptionCard elegida', () => {
    render(<OptionCard label="Retiro" selected onPress={jest.fn()} />)
    expect(estiloDe('radio')).toMatchObject(marcaDeContorno(c, true, c.surface))
    expect(colorDe('Retiro')).toBe(c.text)
  })

  it.each([false, true])('FiltroChip activo (oscuro=%s)', (oscuro) => {
    render(<FiltroChip label="Hoy" activo oscuro={oscuro} onPress={jest.fn()} />)
    expect(estiloDe('button')).toMatchObject(marcaDePastilla(c, true).caja)
    expect(colorDe('Hoy')).toBe(marcaDePastilla(c, true).texto)
  })

  it.each([false, true])('DrawerItem activo (tablet=%s)', (tablet) => {
    render(<DrawerItem label="Ventas" activa oscuro={tablet} onPress={jest.fn()} />)
    expect(estiloDe('button')).toMatchObject(marcaDeMenu(c, true))
    expect(colorDe('Ventas')).toBe(c.text)
  })
})
