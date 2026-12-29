import React from 'react'
import { render, screen } from '@testing-library/react-native'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { radii, themeColors } from '@/libs/theme'
import { cajaDe, conTema, estilo, TEMAS } from '@/core/ui/fw/__testing__/tema'
import { RecibirCompra } from '../../components/RecibirCompra'

jest.mock('@/core/api/client', () => ({ api: { get: jest.fn(() => new Promise(() => {})), post: jest.fn() }, API_URL: '', ApiError: class extends Error {} }))
jest.mock('expo-router', () => ({ useRouter: () => ({ push: jest.fn(), back: jest.fn() }) }))

const COMPRA = {
  id: 'c1', version: 1, numero: 1, proveedorId: 'p1', razonSocialProveedor: 'Prov', totalAmount: 100, condicionPago: { tipo: 'Contado' }, conFactura: false,
  detalles: [{ id: 'l1', productoId: 'p', nombreProducto: 'Balde', cantidad: 4, cantidadIngresada: 4, unidadCompra: 'Unidad', costoUnitarioBaseAmount: 1, subtotalAmount: 4 }],
} as never

describe.each(TEMAS)('estética neutra: recibir mercadería (%s)', (modo) => {
  const c = themeColors[modo]
  beforeEach(async () => {
    conTema(modo)
    await render(
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        <RecibirCompra compra={COMPRA} onVolver={jest.fn()} onHecho={jest.fn()} />
      </QueryClientProvider>,
    )
  })

  it('la tarjeta de las líneas es plana', () => {
    const s = cajaDe(screen.getByText('Cuánto llegó de cada línea'))!
    expect(s).toMatchObject({ borderRadius: radii.tarjetaPlana, backgroundColor: c.surface })
    expect(s.borderWidth ?? 0).toBe(0)
  })

  it('"Llegó" usa el radio de campo de texto', () => {
    expect(estilo(screen.getByLabelText('Llegó de Balde')).borderRadius).toBe(radii.entradaDeTexto)
  })
})
