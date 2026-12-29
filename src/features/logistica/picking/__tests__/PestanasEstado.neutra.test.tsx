import React from 'react'
import { render, screen } from '@testing-library/react-native'
import { radii, themeColors } from '@/libs/theme'
import { TEMAS, conTema, estilo } from '@/core/ui/fw/__testing__/tema'
import { PestanasEstado } from '../PestanasEstado'

afterEach(() => conTema('light'))

describe.each(TEMAS)('PestanasEstado, neutral look (%s)', (tema) => {
  const c = themeColors[tema]
  beforeEach(() => conTema(tema))

  it('the tabs are pills: chosen filled, the rest soft grey, counts readable on both', () => {
    render(<PestanasEstado activa="aPreparar" conteos={{ aPreparar: 12, enPreparacion: 5, empacados: 3, noEntregado: 4 }} onCambiar={jest.fn()} />)
    const [elegida, otra] = screen.getAllByRole('tab')
    for (const t of [elegida, otra]) expect(estilo(t)).toMatchObject({ borderRadius: radii.pastilla, borderWidth: 0 })
    expect(estilo(elegida).backgroundColor).toBe(c.elegidoFill)
    expect(estilo(otra).backgroundColor).toBe(c.surfaceAlt)
    expect(estilo(screen.getByText('A preparar')).color).toBe(c.onElegido)
    expect(estilo(screen.getByText('12')).color).toBe(c.elegidoFill)
    expect(estilo(screen.getByText('5')).color).toBe(c.text)
  })
})
