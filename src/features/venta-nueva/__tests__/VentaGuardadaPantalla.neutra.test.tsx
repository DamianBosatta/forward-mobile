import React from 'react'
import { render, screen } from '@testing-library/react-native'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { radii, themeColors } from '@/libs/theme'
import { conTema, estilo, TEMAS } from '@/core/ui/fw/__testing__/tema'
import { VentaGuardadaPantalla } from '../components/VentaGuardadaPantalla'

const VENTA = { venta: { id: 'v9', codigoPedido: 'A1', clienteId: 'c7', estado: 9, tipoOperacion: 2, version: 1, totalAmount: 10 }, detalles: [], bultos: [] }
jest.mock('@/core/api/client', () => ({
  ...jest.requireActual('@/core/api/client'),
  API_URL: '',
  api: { get: jest.fn((url: string) => (url === '/api/v1/Ventas/v9' ? Promise.resolve(VENTA) : new Promise(() => {}))) },
}))
jest.mock('expo-router', () => ({ useRouter: () => ({ replace: jest.fn(), push: jest.fn(), back: jest.fn() }) }))

describe.each(TEMAS)('estética neutra: venta guardada (%s)', (modo) => {
  it('el resumen es una tarjeta plana', async () => {
    conTema(modo)
    await render(
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        <VentaGuardadaPantalla id="v9" />
      </QueryClientProvider>,
    )
    const s = estilo(await screen.findByTestId('venta-guardada-resumen'))
    expect(s).toMatchObject({ borderRadius: radii.tarjetaPlana, backgroundColor: themeColors[modo].surface })
    expect(s.borderWidth ?? 0).toBe(0)
  })
})
