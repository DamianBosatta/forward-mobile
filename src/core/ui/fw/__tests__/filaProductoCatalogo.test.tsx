import React from 'react'
import { Text } from 'react-native'
import { render, screen } from '@testing-library/react-native'
import { themeColors } from '@/libs/theme'
import { conTema, estilo } from '../__testing__/tema'
import { FilaProductoCatalogo } from '../FilaProductoCatalogo'

jest.mock('expo-image', () => ({ Image: () => null }))

const fila = (extra: object = {}) => (
  <FilaProductoCatalogo
    testID="fila" productoId="p1" nombre="Shampoo" accessibilityLabel="Shampoo" derechaTestID="der"
    estado={<Text>Hay stock</Text>} derecha={<Text>$ 10</Text>} {...extra}
  />
)

describe.each(['light', 'dark'] as const)('FilaProductoCatalogo borde de stock (%s)', (tema) => {
  beforeEach(() => conTema(tema))

  it('por defecto (Stock, ventas, compras) no lleva borde de stock', () => {
    render(fila())
    const e = estilo(screen.getByTestId('fila'))
    expect(e.borderWidth).toBeUndefined()
    expect(e.borderColor).toBeUndefined()
  })

  it('con bordeDeStock "hay" va verde y con "sin" va rojo, finos', () => {
    const { rerender } = render(fila({ bordeDeStock: 'hay' }))
    expect(estilo(screen.getByTestId('fila')).borderColor).toBe(themeColors[tema].success)
    expect(estilo(screen.getByTestId('fila')).borderWidth).toBeLessThanOrEqual(1.5)
    rerender(fila({ bordeDeStock: 'sin' }))
    expect(estilo(screen.getByTestId('fila')).borderColor).toBe(themeColors[tema].danger)
  })
})
