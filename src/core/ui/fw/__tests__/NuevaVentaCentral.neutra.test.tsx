import React from 'react'
import { render, screen } from '@testing-library/react-native'
import { Plus, ShoppingCart } from 'lucide-react-native'
import { themeColors } from '@/libs/theme'
import { NuevaVentaCentral } from '../index'
import { TEMAS, conTema } from '../__testing__/tema'

afterEach(() => conTema('light'))

describe.each(TEMAS)('NuevaVentaCentral: ícono (%s)', (tema) => {
  beforeEach(() => conTema(tema))

  it('"Nueva venta" dibuja el carrito en onFab y no el "+"', () => {
    render(<NuevaVentaCentral onPress={jest.fn()} />)
    expect(screen.UNSAFE_getByType(ShoppingCart).props).toMatchObject({ size: 44, strokeWidth: 2.25, color: themeColors[tema].onFab })
    expect(screen.UNSAFE_queryByType(Plus)).toBeNull()
  })
})
