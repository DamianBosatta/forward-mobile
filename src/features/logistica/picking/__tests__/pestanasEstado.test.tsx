import React from 'react'
import { render, screen } from '@testing-library/react-native'
import { maxFontScale } from '@/libs/theme'
import { TEMAS, conTema, estilo } from '@/core/ui/fw/__testing__/tema'
import { PestanasEstado } from '../PestanasEstado'

afterEach(() => conTema('light'))

const conteos = { aPreparar: 3, enPreparacion: 1, empacados: 0, noEntregado: 0 }

describe.each(TEMAS)('board counters (%s)', (tema) => {
  beforeEach(() => conTema(tema))

  // A word is never split: the name takes the whole width of its tab, under the icon and the count.
  it('the name goes under the icon and the count, not squeezed between them', () => {
    render(<PestanasEstado activa="aPreparar" conteos={conteos} onCambiar={jest.fn()} />)
    expect(estilo(screen.getByRole('tab', { name: 'En preparación: 1 pedido' })).flexDirection).toBe('column')
    const nombre = screen.getByText('En preparación')
    expect(estilo(nombre).flex).toBeUndefined()
    expect(nombre.props.maxFontSizeMultiplier).toBe(maxFontScale)
    expect(nombre.props.android_hyphenationFrequency).toBe('none')
  })

  it('keeps the four tabs with their counts and the selected one', () => {
    render(<PestanasEstado activa="enPreparacion" conteos={conteos} onCambiar={jest.fn()} />)
    expect(screen.getAllByRole('tab')).toHaveLength(4)
    expect(screen.getByRole('tab', { name: 'En preparación: 1 pedido' })).toBeSelected()
    expect(screen.getByText('3')).toBeTruthy()
  })
})
