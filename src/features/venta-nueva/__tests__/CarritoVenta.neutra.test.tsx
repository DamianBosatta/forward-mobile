import React from 'react'
import { render, screen, within } from '@testing-library/react-native'
import { themeColors, typeScale } from '@/libs/theme'
import { conTema, estilo, TEMAS } from '@/core/ui/fw/__testing__/tema'
import { CarritoFlotante } from '../components/CarritoVenta'
import { producto } from '../__testing__/producto'

describe.each(TEMAS)('CarritoFlotante: estética neutra (%s)', (tema) => {
  const c = themeColors[tema]
  beforeEach(() => {
    conTema(tema)
    render(<CarritoFlotante lineas={[{ productoId: 'p1', producto: producto(), cantidad: 1, descuentoPct: 0 }]} onVerVenta={jest.fn()} />)
  })

  it('el total va arriba y "Ver carrito" debajo, a todo el ancho', () => {
    const fila = screen.getByTestId('carrito-barra-fila')
    expect(within(fila).getByText('1 producto · 1 u')).toBeTruthy()
    expect(within(fila).getByTestId('carrito-total')).toBeTruthy()
    expect(within(fila).queryByRole('button')).toBeNull()
    // El botón va directo en la columna del pie, que lo estira a todo el ancho.
    const columna = screen.getByTestId('carrito-barra-contenido')
    expect(within(columna).getByRole('button', { name: /^Ver carrito/ })).toBeTruthy()
    expect(estilo(columna).flexDirection).toBeUndefined()
    expect(estilo(columna).alignItems).toBeUndefined()
  })

  it('el pie se separa de la lista con una línea y el resumen usa el texto secundario', () => {
    expect(estilo(screen.getByTestId('carrito-barra'))).toMatchObject({ borderTopWidth: 1, borderTopColor: c.border })
    expect(estilo(screen.getByText('1 producto · 1 u'))).toMatchObject({ color: c.textSecondary, fontSize: typeScale.secundario.fontSize })
  })
})
