import React from 'react'
import { render, screen } from '@testing-library/react-native'
import { radii, themeColors } from '@/libs/theme'
import { TEMAS, conTema, estilo } from '@/core/ui/fw/__testing__/tema'
import { TotalesDeStock } from '../components/TotalesDeStock'
import { SIN_FILTROS } from '../lib/stock-presentacion'

const RESUMEN = { totales: { filas: 2, articulos: 16, sinStock: 1, enAlerta: 4, conStock: 15, sinPeso: 0 }, depositos: [], lineas: [], marcas: [] }
afterEach(() => conTema('light'))

describe.each(TEMAS)('Stock totals, neutral look (%s)', (tema) => {
  const c = themeColors[tema]
  beforeEach(() => conTema(tema))

  it('the total cards are flat', () => {
    render(<TotalesDeStock resumen={RESUMEN as never} conError={false} vista="tarjetas" valorCosto={null} />)
    const tarjeta = estilo(screen.getByLabelText('Artículos: 16'))
    expect(tarjeta).toMatchObject({ backgroundColor: c.surface, borderRadius: radii.tarjetaPlana })
    expect(tarjeta.borderWidth).toBeUndefined()
  })

  it.each([['SinStock' as const, 'sin stock: 1'], ['EnAlerta' as const, 'bajo mínimo: 4']])('the chosen counter (%s) is a filled pill with a readable number', (estado, nombre) => {
    render(<TotalesDeStock resumen={RESUMEN as never} conError={false} vista="lista" valorCosto={null} contadores={{ filtros: { ...SIN_FILTROS, estados: [estado] }, onCambiar: jest.fn() }} />)
    const elegido = screen.getByRole('button', { name: nombre })
    const otro = screen.getByRole('button', { name: 'productos: 16' })
    for (const b of [elegido, otro]) expect(estilo(b)).toMatchObject({ borderRadius: radii.pastilla, borderWidth: 0 })
    expect(estilo(elegido).backgroundColor).toBe(c.elegidoFill)
    expect(estilo(otro).backgroundColor).toBe(c.surfaceAlt)
    expect(estilo(screen.getByText(estado === 'SinStock' ? '1' : '4')).color).toBe(c.onElegido)
  })
})
