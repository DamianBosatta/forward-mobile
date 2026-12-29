import React from 'react'
import { render, screen } from '@testing-library/react-native'
import { themeColors, typeScale } from '@/libs/theme'
import { conTema, estilo, TEMAS } from '@/core/ui/fw/__testing__/tema'
import { ProductoCatalogoCard } from '../components/ProductoCatalogoCard'
import { producto } from '../__testing__/producto'

describe.each(TEMAS)('ProductoCatalogoCard: estética neutra (%s)', (tema) => {
  it('las unidades cargadas van en el verde de los botones y resaltadas', () => {
    conTema(tema)
    const p = producto()
    render(<ProductoCatalogoCard producto={p} cantidad={3} linea={{ productoId: p.id, producto: p, cantidad: 3, descuentoPct: 0 }} verCantidades={false} onAbrirOferta={jest.fn()} />)
    expect(estilo(screen.getByTestId('linea-resumen-p1'))).toMatchObject({ color: themeColors[tema].accentText, fontWeight: typeScale.cuerpoDestacado.fontWeight })
  })
})
