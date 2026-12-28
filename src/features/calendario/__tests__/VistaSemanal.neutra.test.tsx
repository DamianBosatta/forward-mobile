// Neutral look: today's heading in the week is an outline in the text colour, without the teal fill.
import React from 'react'
import { render, screen } from '@testing-library/react-native'
import { radii, themeColors } from '@/libs/theme'
import { conTema, estilo } from '@/core/ui/fw/__testing__/tema'
import { VistaSemanal } from '../VistaSemanal'
import type { Arrastre } from '../ArrastreSemana'
import { cabeceraDeDia, type DiaSemana } from '../semana'

const dias = [{ fecha: '2026-10-21', numero: 21, corto: 'mié' }, { fecha: '2026-10-22', numero: 22, corto: 'jue' }] as unknown as DiaSemana[]
const arrastre = { levantado: null, medirDia: jest.fn() } as unknown as Arrastre

describe.each(['light', 'dark'] as const)('VistaSemanal, neutral look (%s)', (tema) => {
  const c = themeColors[tema]
  beforeEach(() => conTema(tema))
  const pintar = () => render(<VistaSemanal dias={dias} hoy="2026-10-22" porDia={new Map()} onAbrir={jest.fn()} entregas={null} arrastre={arrastre} onReprogramar={jest.fn()} />)
  const fila = (nodo: any) => {
    let actual = nodo.parent
    while (actual && estilo(actual).flexDirection === undefined) actual = actual.parent
    return estilo(actual)
  }

  it('today: outline of 2 in the text colour, radius 12, no fill, padding net of the outline', () => {
    pintar()
    const hoy = screen.getByText('Hoy')
    expect(estilo(hoy).color).toBe(c.text)
    expect(fila(hoy)).toMatchObject({ borderWidth: 2, borderColor: c.text, backgroundColor: 'transparent', borderRadius: radii.contorno, paddingVertical: 4, paddingHorizontal: 6 })
  })

  it('another day keeps the same size with a transparent outline', () => {
    pintar()
    expect(fila(screen.getByText(cabeceraDeDia(dias[0])))).toMatchObject({ borderWidth: 2, borderColor: 'transparent', paddingVertical: 4, paddingHorizontal: 6 })
  })
})
