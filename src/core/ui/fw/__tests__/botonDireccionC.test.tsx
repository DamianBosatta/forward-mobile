import React from 'react'
import { render, screen } from '@testing-library/react-native'
import { radii, themeColors } from '@/libs/theme'
import { Button } from '../index'
import { contraste } from '../__testing__/contraste'
import { TEMAS, conTema, estilo } from '../__testing__/tema'

afterEach(() => conTema('light'))

const boton = () => estilo(screen.getByRole('button', { name: 'Volver' }))

describe.each(TEMAS)('Button, dirección C (%s)', (tema) => {
  const c = themeColors[tema]
  beforeEach(() => conTema(tema))

  it('es un rectángulo redondeado, no una píldora', () => {
    render(<Button label="Volver" onPress={jest.fn()} />)
    expect(boton().borderRadius).toBe(radii.boton)
  })

  it('el secundario habilitado lleva contorno de 1 px', () => {
    render(<Button label="Volver" variant="secundario" onPress={jest.fn()} />)
    expect(boton()).toMatchObject({ borderWidth: 1, borderColor: c.borderStrong })
  })

  it('deshabilitado no lleva contorno', () => {
    render(<Button label="Volver" variant="secundario" disabled onPress={jest.fn()} />)
    expect(boton().borderWidth).toBeUndefined()
    expect(boton().borderColor).toBeUndefined()
  })

  it('el contorno se distingue de la tarjeta y del fondo (3:1)', () => {
    expect(contraste(c.borderStrong, c.surface)).toBeGreaterThanOrEqual(3)
    expect(contraste(c.borderStrong, c.bg)).toBeGreaterThanOrEqual(3)
  })
})
