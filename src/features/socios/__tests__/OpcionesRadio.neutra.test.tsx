import React from 'react'
import { render, screen } from '@testing-library/react-native'
import { radii, themeColors } from '@/libs/theme'
import { conTema, estilo, TEMAS } from '@/core/ui/fw/__testing__/tema'
import { OpcionesRadio } from '../components/OpcionesRadio'

const OPCIONES = [{ value: 'a', label: 'Uno' }, { value: 'b', label: 'Dos' }]

describe.each(TEMAS)('OpcionesRadio, neutral look (%s)', (tema) => {
  beforeEach(() => conTema(tema))
  const c = themeColors[tema]

  it.each([
    ['plain', {}, 'surface'],
    ['in a card', { enTarjeta: true }, null],
    ['as pills', { enPastilla: true }, 'surfaceAlt'],
  ] as const)('%s: chosen takes the 2 pt outline, radius 12, 56 pt, its fill', (_nombre, forma, fondo) => {
    render(<OpcionesRadio titulo="Grupo" opciones={OPCIONES} valor="a" onChange={jest.fn()} {...forma} />)
    const base = { borderWidth: 2, borderRadius: radii.contorno, backgroundColor: fondo ? c[fondo] : 'transparent', minHeight: 56 }
    expect(estilo(screen.getByRole('radio', { name: 'Uno' }))).toMatchObject({ ...base, borderColor: c.text })
    expect(estilo(screen.getByRole('radio', { name: 'Dos' }))).toMatchObject({ ...base, borderColor: 'transparent' })
    expect(estilo(screen.getByText('Uno')).color).toBe(c.text)
  })
})
