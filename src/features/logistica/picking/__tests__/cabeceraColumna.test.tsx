import React from 'react'
import { render, screen } from '@testing-library/react-native'
import { radii, themeColors } from '@/libs/theme'
import { conTema, estilo } from '@/core/ui/fw/__testing__/tema'
import { marcaDeHecho } from '@/core/ui/fw/marcaDeHecho'
import { CabeceraColumna, ColumnaTablero } from '../ColumnaTablero'
import { COLUMNAS, subtotalDeColumna, type VentaTablero } from '../tablero'

describe.each(['light', 'dark'] as const)('CabeceraColumna (%s)', (tema) => {
  beforeEach(() => conTema(tema))

  it('MD-13/MD-25: the title stays on one line and shrinks to fit instead of breaking next to the count', () => {
    render(<CabeceraColumna id="noEntregado" items={[]} />)
    const titulo = screen.getByRole('header')
    expect(titulo.props.numberOfLines).toBe(1)
    expect(titulo.props.adjustsFontSizeToFit).toBe(true)
  })

  it('MV-11: "No entregado" with nothing in it is neutral, and with orders it keeps the danger fill', () => {
    const c = themeColors[tema]
    const { rerender } = render(<CabeceraColumna id="noEntregado" items={[]} />)
    expect(estilo(screen.getByTestId('cabecera-noEntregado')).backgroundColor).toBe(c.surface)
    rerender(<CabeceraColumna id="noEntregado" items={[{ unidadesCount: 1, piezasCount: 0 }] as unknown as VentaTablero[]} />)
    expect(estilo(screen.getByTestId('cabecera-noEntregado')).backgroundColor).toBe(c.dangerFill)
  })

  it('MV-11: the secondary text on the done and danger fills is not dimmed (it would fall under AA)', () => {
    const una = [{ unidadesCount: 2, piezasCount: 1 }] as unknown as VentaTablero[]
    render(<><CabeceraColumna id="empacados" items={una} /><CabeceraColumna id="noEntregado" items={una} /></>)
    expect(estilo(screen.getByText('1 pieza')).opacity).toBe(1)
    expect(estilo(screen.getByText('Hay que reprogramar')).opacity).toBe(1)
  })

  it.each(['aPreparar', 'enPreparacion'] as const)('S8: "%s" is what comes next, outlined in the text colour on a card fill', (id) => {
    const c = themeColors[tema]
    render(<CabeceraColumna id={id} items={[]} />)
    expect(estilo(screen.getByTestId(`cabecera-${id}`))).toMatchObject({ backgroundColor: c.surface, borderColor: c.text, borderWidth: 2, borderRadius: radii.tarjetaPlana, padding: 18 })
    expect(estilo(screen.getByRole('header')).color).toBe(c.text)
    expect(estilo(screen.getByText('0 unidades'))).toMatchObject({ color: c.text, opacity: 1 })
    expect(screen.queryAllByTestId('cabecera-hecha', { includeHiddenElements: true })).toHaveLength(0)
  })

  it('S8: "empacados" is done: the done mark with a tick', () => {
    const c = themeColors[tema]
    render(<CabeceraColumna id="empacados" items={[]} />)
    expect(estilo(screen.getByTestId('cabecera-empacados')).backgroundColor).toBe(marcaDeHecho(c).fondo)
    expect(estilo(screen.getByRole('header')).color).toBe(marcaDeHecho(c).tinta)
    expect(screen.getAllByTestId('cabecera-hecha', { includeHiddenElements: true }).length).toBeGreaterThan(0)
  })

  it('the empty column card uses the flat card radius', () => {
    render(<ColumnaTablero id="empacados" columna={{ items: [], total: 0 } as never} hoy="2026-10-22" onAbrir={jest.fn()} />)
    let tarjeta = screen.getByText(COLUMNAS.find((x) => x.id === 'empacados')!.vacia).parent!
    while (estilo(tarjeta).backgroundColor === undefined) tarjeta = tarjeta.parent!
    expect(estilo(tarjeta)).toMatchObject({ backgroundColor: themeColors[tema].surface, borderRadius: radii.tarjetaPlana })
  })

  it('every column header has the same minimum height and a gap before the count', () => {
    render(<><CabeceraColumna id="noEntregado" items={[]} /><CabeceraColumna id="empacados" items={[]} /></>)
    const a = estilo(screen.getByTestId('cabecera-noEntregado'))
    const b = estilo(screen.getByTestId('cabecera-empacados'))
    expect(a.minHeight).toBeGreaterThan(0)
    expect(a.minHeight).toBe(b.minHeight)
    expect(a.gap).toBeGreaterThanOrEqual(12)
  })
})

describe('subtotalDeColumna', () => {
  const con = (unidadesCount: number, piezasCount = 0) => [{ unidadesCount, piezasCount }] as unknown as VentaTablero[]

  it.each([[0, '0 unidades'], [1, '1 unidad'], [2, '2 unidades']])('counts %i units as "%s"', (n, texto) => {
    expect(subtotalDeColumna('aPreparar', con(n))).toBe(texto)
  })

  it('keeps pieces and the reschedule text as before', () => {
    expect(subtotalDeColumna('empacados', con(0, 1))).toBe('1 pieza')
    expect(subtotalDeColumna('empacados', con(0, 3))).toBe('3 piezas')
    expect(subtotalDeColumna('noEntregado', [])).toBe('Hay que reprogramar')
  })
})
