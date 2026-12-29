import React from 'react'
import { StyleSheet } from 'react-native'
import { render, screen } from '@testing-library/react-native'
import { Polygon } from 'react-native-svg'
import { themeColors, useThemeStore } from '@/libs/theme'
import { HeroCargando, HeroDeInicio } from '../components/PiezasDeInicio'

const estilo = (testID: string) => StyleSheet.flatten(screen.getByTestId(testID).props.style)
const colorDe = (texto: string) => StyleSheet.flatten(screen.getByText(texto).props.style).color

describe.each(['light', 'dark'] as const)('el hero de Inicio sigue el tema (%s)', (modo) => {
  const c = themeColors[modo]
  beforeEach(() => useThemeStore.setState({ mode: modo }))
  afterAll(() => useThemeStore.setState({ mode: 'system' }))

  it('tarjeta neutra sin borde, cifra en el color del texto y apoyo en el secundario', () => {
    render(<HeroDeInicio testID="hero" etiqueta="Mi día" cifra="10 pendientes" meta="Todo al día." />)
    expect(estilo('hero')).toMatchObject({ backgroundColor: c.surface })
    expect(estilo('hero')?.borderWidth ?? 0).toBe(0)
    expect(colorDe('10 pendientes')).toBe(c.text)
    expect(colorDe('Mi día')).toBe(c.textSecondary)
    expect(colorDe('Todo al día.')).toBe(c.textSecondary)
  })

  it('el motivo es un solo triángulo en el teal de marca', () => {
    render(<HeroDeInicio testID="hero" etiqueta="Mi día" cifra="10 pendientes" />)
    const triangulos = screen.UNSAFE_getAllByType(Polygon)
    expect(triangulos).toHaveLength(1)
    expect(triangulos[0]!.props.fill).toBe(c.brand)
  })

  it('una cifra que pide atención usa el color de ese estado', () => {
    render(<HeroDeInicio testID="hero" etiqueta="Bajo el mínimo" cifra="3 productos" atencion />)
    expect(colorDe('3 productos')).toBe(c.chip.porAutorizar.text)
  })

  it('mientras carga, la misma tarjeta neutra con bloques grises', () => {
    render(<HeroCargando accessibilityLabel="Cargando Mi día" />)
    const hero = screen.getByTestId('hero-cargando')
    expect(StyleSheet.flatten(hero.props.style)).toMatchObject({ backgroundColor: c.surface })
    expect(StyleSheet.flatten(hero.props.style).borderWidth ?? 0).toBe(0)
    const bloques = hero.children as unknown as { props: { style: unknown } }[]
    for (const b of bloques) expect(StyleSheet.flatten(b.props.style as never).backgroundColor).toBe(c.surface2)
  })
})
