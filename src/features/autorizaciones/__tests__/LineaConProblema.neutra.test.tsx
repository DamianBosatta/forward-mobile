import React from 'react'
import { render, screen } from '@testing-library/react-native'
import { radii } from '@/libs/theme'
import { estilo } from '@/core/ui/fw/__testing__/tema'
import { LineaConProblema } from '../components/LineaConProblema'

it('LineaConProblema uses the content card radius', () => {
  render(<LineaConProblema subtotal="$ 10" linea={{ severidad: 'stock', conflictos: [], detalle: { id: 'd1', productoNombre: 'Shampoo', cantidad: 1 } }} />)
  expect(estilo(screen.getByTestId('linea-con-problema-d1'))).toMatchObject({ borderRadius: radii.tarjetaPlana, borderLeftWidth: 5 })
})
