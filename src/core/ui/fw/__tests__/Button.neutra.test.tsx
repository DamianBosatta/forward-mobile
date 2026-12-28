import React from 'react'
import { render, screen } from '@testing-library/react-native'
import { radii, themeColors } from '@/libs/theme'
import { Button, type ButtonSize } from '../index'
import { TEMAS, conTema, estilo } from '../__testing__/tema'
import { contraste } from '../__testing__/contraste'

afterEach(() => conTema('light'))

const boton = () => estilo(screen.getByRole('button', { name: 'Volver' }))
const dibujar = (size?: ButtonSize) => render(<Button label="Volver" size={size} onPress={jest.fn()} />)

describe.each(TEMAS)('Button, medidas de la estética neutra (%s)', (tema) => {
  const c = themeColors[tema]
  beforeEach(() => conTema(tema))

  it('el tamaño md mide 56 como mínimo', () => {
    dibujar()
    expect(boton().minHeight).toBe(56)
  })

  it.each([
    ['lg', 64],
    ['xl', 72],
  ] as const)('el tamaño %s conserva su alto de %i', (size, alto) => {
    dibujar(size)
    expect(boton().minHeight).toBe(alto)
  })

  it.each(['md', 'lg', 'xl'] as const)('el tamaño %s usa el radio recto', (size) => {
    dibujar(size)
    expect(boton().borderRadius).toBe(radii.botonRecto)
  })

  it('el primario conserva su verde', () => {
    dibujar()
    expect(boton().backgroundColor).toBe(c.primaryBg)
  })

  it('el destructivo con contorno conserva su borde de 2 px', () => {
    render(<Button label="Volver" variant="peligroContorno" onPress={jest.fn()} />)
    expect(boton().borderWidth).toBe(2)
  })

  const colorDelTexto = () => estilo(screen.getByText('Volver')).color as string

  it('el destructivo de las ventanas va en rojo pleno con texto blanco, sin borde y con 4,5:1', () => {
    render(<Button label="Volver" variant="peligroFuerte" onPress={jest.fn()} />)
    expect(boton().backgroundColor).toBe(c.dangerStrong)
    expect(colorDelTexto()).toBe(c.onDangerStrong)
    expect(boton().borderWidth).toBeUndefined()
    expect(contraste(c.onDangerStrong, c.dangerStrong)).toBeGreaterThanOrEqual(4.5)
  })

  it('el destructivo de las hojas conserva el coral', () => {
    render(<Button label="Volver" variant="peligro" onPress={jest.fn()} />)
    expect(boton().backgroundColor).toBe(c.dangerFill)
    expect(colorDelTexto()).toBe(c.onState)
  })
})
