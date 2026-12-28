import React from 'react'
import { render, screen } from '@testing-library/react-native'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { radii, themeColors } from '@/libs/theme'
import { conTema, estilo, TEMAS } from '@/core/ui/fw/__testing__/tema'
import { CompraGuardadaPantalla } from '../../components/CompraGuardadaPantalla'

const COMPRA = {
  id: 'c1', version: 1, numero: 2, proveedorId: 'p1', razonSocialProveedor: 'Prov', estado: 'Confirmado', totalAmount: 100,
  fecha: '2026-11-11T15:00:00Z', condicionPago: { tipo: 'Contado' }, conFactura: false, detalles: [],
}
jest.mock('@/core/api/client', () => ({
  api: { get: jest.fn((url: string) => (url === '/api/v1/Compras/c1' ? Promise.resolve(COMPRA) : new Promise(() => {}))) },
  API_URL: '', ApiError: class extends Error {},
}))
jest.mock('expo-router', () => ({ useRouter: () => ({ push: jest.fn(), replace: jest.fn(), back: jest.fn() }) }))
jest.mock('@/core/auth/RequirePermission', () => ({ usePermissions: () => ({ canDo: () => true }) }))

describe.each(TEMAS)('estética neutra: compra guardada (%s)', (modo) => {
  it('el resumen es una tarjeta plana', async () => {
    conTema(modo)
    await render(
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        <CompraGuardadaPantalla id="c1" />
      </QueryClientProvider>,
    )
    const s = estilo(await screen.findByTestId('compra-guardada-resumen'))
    expect(s).toMatchObject({ borderRadius: radii.tarjetaPlana, backgroundColor: themeColors[modo].surface })
    expect(s.borderWidth ?? 0).toBe(0)
  })
})
