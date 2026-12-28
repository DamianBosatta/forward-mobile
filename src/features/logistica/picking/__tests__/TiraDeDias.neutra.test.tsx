import React from 'react'
import { render, screen } from '@testing-library/react-native'
import { radii, themeColors } from '@/libs/theme'
import { TEMAS, conTema, estilo } from '@/core/ui/fw/__testing__/tema'
import { TiraDeDias } from '../TiraDeDias'

const dias = [
  { fecha: '2026-10-09', numero: 9, semana: 'vie', esHoy: true },
  { fecha: '2026-10-10', numero: 10, semana: 'sáb', esHoy: false },
  { fecha: '2026-10-12', numero: 12, semana: 'lun', esHoy: false },
]
afterEach(() => conTema('light'))

describe.each(TEMAS)('TiraDeDias, neutral look (%s)', (tema) => {
  const c = themeColors[tema]
  beforeEach(() => conTema(tema))

  it('the days are pills; the chosen one is filled and a holiday keeps no fill', () => {
    render(<TiraDeDias dias={dias as never} elegido="2026-10-09" esFeriado={(f) => f === '2026-10-12'} onElegir={jest.fn()} />)
    const [elegido, otro, feriado] = screen.getAllByRole('radio')
    for (const d of [elegido, otro, feriado]) expect(estilo(d)).toMatchObject({ borderRadius: radii.pastilla, borderWidth: 0 })
    expect(estilo(elegido).backgroundColor).toBe(c.elegidoFill)
    expect(estilo(otro).backgroundColor).toBe(c.surfaceAlt)
    expect(estilo(feriado).backgroundColor).toBe('transparent')
    expect(estilo(screen.getByText('9')).color).toBe(c.onElegido)
  })
})
