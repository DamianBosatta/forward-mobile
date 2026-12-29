import React from 'react'
import { render, screen } from '@testing-library/react-native'
import { ALTO_DE_PASTILLA, radii, themeColors } from '@/libs/theme'
import { TEMAS, conTema, estilo } from '@/core/ui/fw/__testing__/tema'
import { BotonFiltros, SelectorDeVista } from '../components/FiltrosDeStock'
import { SIN_FILTROS } from '../lib/stock-presentacion'

afterEach(() => conTema('light'))

describe.each(TEMAS)('Stock filters, neutral look (%s)', (tema) => {
  const c = themeColors[tema]
  beforeEach(() => conTema(tema))

  it('the view selector is two 48 pills without a box around', () => {
    render(<SelectorDeVista vista="tarjetas" onCambiar={jest.fn()} />)
    const [elegida, otra] = screen.getAllByRole('radio')
    for (const b of [elegida, otra]) expect(estilo(b)).toMatchObject({ width: 48, height: 48, borderRadius: radii.pastilla, borderWidth: 0 })
    expect(estilo(elegida).backgroundColor).toBe(c.elegidoFill)
    expect(estilo(otra).backgroundColor).toBe(c.surfaceAlt)
    expect(estilo(screen.getByLabelText('Cambiar vista de stock')).backgroundColor).toBeUndefined()
  })

  it.each([[[], c.surfaceAlt, c.text], [['SinStock' as const], c.elegidoFill, c.onElegido]])('"Filtros" is a 48 pill (%j)', (estados, fondo, texto) => {
    render(<BotonFiltros filtros={{ ...SIN_FILTROS, estados }} onPress={jest.fn()} />)
    expect(estilo(screen.getByRole('button'))).toMatchObject({ minHeight: ALTO_DE_PASTILLA, borderRadius: radii.pastilla, borderWidth: 0, backgroundColor: fondo })
    expect(estilo(screen.getByText(/Filtros/)).color).toBe(texto)
  })
})
