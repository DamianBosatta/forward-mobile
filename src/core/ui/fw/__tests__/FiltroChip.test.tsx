import React from 'react'
import { StyleSheet } from 'react-native'
import { render, screen } from '@testing-library/react-native'
import { themeColors } from '@/libs/theme'
import { FiltroChip } from '../FiltroChip'
import { conTema } from '../__testing__/tema'

afterEach(() => conTema('light'))

describe('FiltroChip', () => {
  it.each([false, true])('se toca con el dedo: mide 44 de alto como mínimo (oscuro: %s)', (oscuro) => {
    render(<FiltroChip label="Hay stock" activo={false} oscuro={oscuro} onPress={jest.fn()} />)
    expect(StyleSheet.flatten(screen.getByRole('button', { name: 'Hay stock' }).props.style).minHeight).toBeGreaterThanOrEqual(44)
  })

  it('el lector oye la etiqueta propia y el rol de grupo, y el activo lleva tilde', () => {
    render(<FiltroChip label="Todos · 3" accessibilityLabel="Todos: 3" rol="radio" activo onPress={jest.fn()} />)
    const chip = screen.getByRole('radio', { name: 'Todos: 3' })
    expect(chip.props.accessibilityState).toMatchObject({ checked: true, selected: true })
    expect(screen.getByTestId('chip-tilde')).toBeTruthy()
  })

  it.each(['light', 'dark'] as const)('el inactivo se ve sobre una tarjeta surface: ficha surface con contorno fino (tema %s)', (tema) => {
    conTema(tema)
    render(<FiltroChip label="Hay stock" activo={false} onPress={jest.fn()} />)
    const estilo = StyleSheet.flatten(screen.getByRole('button', { name: 'Hay stock' }).props.style)
    expect(estilo.backgroundColor).toBe(themeColors[tema].surface)
    expect(estilo.borderColor).toBe(themeColors[tema].border)
    expect(estilo.borderColor).not.toBe(themeColors[tema].surface)
  })

  it('por defecto la etiqueta puede partirse en dos líneas (sin numberOfLines)', () => {
    render(<FiltroChip label="Con stock" activo={false} onPress={jest.fn()} />)
    expect(screen.getByText('Con stock').props.numberOfLines).toBeUndefined()
  })

  it('con unaLinea la etiqueta se queda en una sola línea', () => {
    render(<FiltroChip label="Con stock" unaLinea activo={false} onPress={jest.fn()} />)
    expect(screen.getByText('Con stock').props.numberOfLines).toBe(1)
  })

  it('con unaLinea el chip no se achica: la etiqueta entra entera', () => {
    render(<FiltroChip label="Hay stock" unaLinea activo={false} onPress={jest.fn()} />)
    expect(StyleSheet.flatten(screen.getByRole('button', { name: 'Hay stock' }).props.style).flexShrink).toBe(0)
    expect(StyleSheet.flatten(screen.getByText('Hay stock').props.style).flexShrink).toBe(0)
  })
})
