import React from 'react'
import { render, screen } from '@testing-library/react-native'
import { radii, themeColors } from '@/libs/theme'
import { TEMAS, conTema, estilo } from '../__testing__/tema'
import { FiltroChip } from '../FiltroChip'

afterEach(() => conTema('light'))

describe.each(TEMAS)('FiltroChip, neutral look (%s)', (tema) => {
  const c = themeColors[tema]
  beforeEach(() => conTema(tema))

  it.each([false, true])('is a 48 high pill; chosen is filled, not chosen is soft grey without border (on top bar: %s)', (oscuro) => {
    render(<><FiltroChip label="Elegido" activo oscuro={oscuro} onPress={jest.fn()} /><FiltroChip label="Otro" activo={false} oscuro={oscuro} onPress={jest.fn()} /></>)
    const elegido = screen.getByRole('button', { name: 'Elegido' })
    const otro = screen.getByRole('button', { name: 'Otro' })
    for (const chip of [elegido, otro]) expect(estilo(chip)).toMatchObject({ minHeight: 48, borderRadius: radii.pastilla, borderWidth: 0 })
    expect(estilo(elegido).backgroundColor).toBe(c.elegidoFill)
    expect(estilo(otro).backgroundColor).toBe(c.surfaceAlt)
    expect(estilo(screen.getByText('Elegido')).color).toBe(c.onElegido)
    expect(estilo(screen.getByText('Otro')).color).toBe(c.text)
  })
})
