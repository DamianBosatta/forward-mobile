import React from 'react'
import { render, screen } from '@testing-library/react-native'
import { radii, themeColors } from '@/libs/theme'
import { TEMAS, conTema, estilo } from '../__testing__/tema'
import { CalendarioAvisosTabs } from '../CalendarioAvisosTabs'

afterEach(() => conTema('light'))

describe.each(TEMAS)('CalendarioAvisosTabs, neutral look (%s)', (tema) => {
  const c = themeColors[tema]
  beforeEach(() => conTema(tema))

  it('both views are 48 high pills and the chosen one is filled', () => {
    render(<CalendarioAvisosTabs actual="calendario" onElegir={jest.fn()} />)
    const elegida = screen.getByRole('tab', { name: 'Calendario' })
    const otra = screen.getByRole('tab', { name: 'Avisos' })
    for (const t of [elegida, otra]) expect(estilo(t)).toMatchObject({ minHeight: 48, borderRadius: radii.pastilla, borderWidth: 0 })
    expect(estilo(elegida).backgroundColor).toBe(c.elegidoFill)
    expect(estilo(otra).backgroundColor).toBe(c.surfaceAlt)
    expect(estilo(screen.getByText('Calendario')).color).toBe(c.onElegido)
    expect(estilo(screen.getByTestId('vista-calendario-avisos')).borderWidth).toBeUndefined()
  })

  it('the count stays visible on the chosen pill: inverted colours', () => {
    render(<CalendarioAvisosTabs actual="avisos" sinLeer={3} onElegir={jest.fn()} />)
    expect(estilo(screen.getByText('3')).color).toBe(c.elegidoFill)
    expect(estilo(screen.getByText('3').parent!.parent!).backgroundColor).toBe(c.onElegido)
  })
})
