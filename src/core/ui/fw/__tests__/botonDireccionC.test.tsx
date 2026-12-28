import React from 'react'
import { render, screen } from '@testing-library/react-native'
import { radii, themeColors } from '@/libs/theme'
import { Button } from '../index'
import { PressableFx } from '../PressableFx'
import { contraste } from '../__testing__/contraste'
import { TEMAS, conTema, estilo } from '../__testing__/tema'

afterEach(() => conTema('light'))

const boton = () => estilo(screen.getByRole('button', { name: 'Volver' }))

describe.each(TEMAS)('Button, estética neutra (%s)', (tema) => {
  const c = themeColors[tema]
  beforeEach(() => conTema(tema))

  it('es un rectángulo redondeado, no una píldora', () => {
    render(<Button label="Volver" onPress={jest.fn()} />)
    expect(boton().borderRadius).toBe(radii.botonRecto)
  })

  it('el secundario habilitado va con relleno gris suave y sin contorno', () => {
    render(<Button label="Volver" variant="secundario" onPress={jest.fn()} />)
    expect(boton().backgroundColor).toBe(c.surfaceAlt)
    expect(boton().borderWidth).toBeUndefined()
    expect(boton().borderColor).toBeUndefined()
  })

  it('el toque del secundario se ve sobre su relleno', () => {
    render(<Button label="Volver" variant="secundario" onPress={jest.fn()} />)
    expect(screen.UNSAFE_getByType(PressableFx).props.android_ripple.color).toBe(c.border)
  })

  it('deshabilitado no lleva contorno', () => {
    render(<Button label="Volver" variant="secundario" disabled onPress={jest.fn()} />)
    expect(boton().borderWidth).toBeUndefined()
    expect(boton().borderColor).toBeUndefined()
  })

  it('el texto del secundario se lee sobre su relleno (4,5:1)', () => {
    expect(contraste(c.text, c.surfaceAlt)).toBeGreaterThanOrEqual(4.5)
  })
})
