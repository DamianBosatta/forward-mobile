// Neutral look: today in the month grid is an outline in the text colour, without the teal fill.
import React from 'react'
import { render, screen, within } from '@testing-library/react-native'
import { themeColors } from '@/libs/theme'
import { conTema, estilo } from '@/core/ui/fw/__testing__/tema'
import { GrillaMensual } from '../GrillaMensual'

const mes = { semanas: [[{ fecha: '2026-10-21', numero: 21, delMes: true }, { fecha: '2026-10-22', numero: 22, delMes: true }]] } as unknown as React.ComponentProps<typeof GrillaMensual>['mes']

describe.each(['light', 'dark'] as const)('GrillaMensual, neutral look (%s)', (tema) => {
  const c = themeColors[tema]
  beforeEach(() => conTema(tema))
  const numero = (fecha: string, n: string) => within(screen.getByTestId(`celda-${fecha}`)).getByText(n)
  const circulo = (nodo: any) => {
    let actual = nodo.parent
    while (actual && estilo(actual).minWidth === undefined) actual = actual.parent
    return estilo(actual)
  }

  it('today: outline of 2 in the text colour, no fill, number in the text colour', () => {
    render(<GrillaMensual mes={mes} hoy="2026-10-22" porDia={new Map()} onElegirDia={jest.fn()} entregas={null} />)
    const hoy = numero('2026-10-22', '22')
    expect(estilo(hoy).color).toBe(c.text)
    expect(circulo(hoy)).toMatchObject({ borderWidth: 2, borderColor: c.text, backgroundColor: 'transparent' })
  })

  it('another day keeps the same size with a transparent outline', () => {
    render(<GrillaMensual mes={mes} hoy="2026-10-22" porDia={new Map()} onElegirDia={jest.fn()} entregas={null} />)
    expect(circulo(numero('2026-10-21', '21'))).toMatchObject({ borderWidth: 2, borderColor: 'transparent', backgroundColor: 'transparent' })
  })
})
