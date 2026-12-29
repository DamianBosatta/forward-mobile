import React from 'react'
import { render, screen } from '@testing-library/react-native'
import { radii } from '@/libs/theme'
import { cajaDe, conTema, estilo, TEMAS } from '@/core/ui/fw/__testing__/tema'
import { CarritoCompra } from '../../components/CarritoCompra'

describe.each(TEMAS)('estética neutra: carrito de compra (%s)', (modo) => {
  beforeEach(async () => {
    conTema(modo)
    await render(
      <CarritoCompra lineas={[]} onEditarProductos={jest.fn()} onAbrirLinea={jest.fn()} gastosTexto="" onGastos={jest.fn()} gastosInvalidos={false} subtotal={0} gastos={0} />,
    )
  })

  it('las tarjetas usan el radio de tarjeta plana', () => {
    expect(cajaDe(screen.getByText('Productos'))!.borderRadius).toBe(radii.tarjetaPlana)
  })

  it('"Agregar productos" es un botón recto', () => {
    expect(estilo(screen.getByRole('button', { name: 'Agregar productos' })).borderRadius).toBe(radii.botonRecto)
  })
})
