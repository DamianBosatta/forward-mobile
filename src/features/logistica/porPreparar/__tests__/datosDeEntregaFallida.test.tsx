import React from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor } from '@testing-library/react-native'
import { useAuthStore } from '@/features/auth/store/auth.store'
import { themeColors, useThemeStore } from '@/libs/theme'
import type { VentaPreparacion } from '@/libs/api-client/logistica'
import { DatosDeEntregaFallida } from '../DatosDeEntregaFallida'

const mockGet = jest.fn()
jest.mock('@/core/api/client', () => ({
  API_URL: 'http://api.test',
  api: { get: (url: string) => mockGet(url) },
}))

const pedido = { id: 'v6', hojaRutaId: 'h9', estado: 7 } as unknown as VentaPreparacion

const permisos = (...p: { module: string; canRead?: boolean }[]) =>
  useAuthStore.setState({ user: { id: 'u9', username: 'ramiro', roles: [], depositoId: 'd1', permissions: p } } as never)

const urls = () => mockGet.mock.calls.map(([u]) => String(u))

function pintar() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(<QueryClientProvider client={qc}><DatosDeEntregaFallida pedido={pedido} /></QueryClientProvider>)
}

describe.each(Object.keys(themeColors) as Array<keyof typeof themeColors>)('DatosDeEntregaFallida (%s)', (esquema) => {
  beforeEach(() => {
    useThemeStore.setState({ mode: esquema } as never)
    mockGet.mockReset()
    mockGet.mockImplementation((url: string) =>
      url.includes('/HojasRuta/') || url.includes('/hojas-ruta/') || url.includes('hoja')
        ? Promise.resolve({ choferNombre: 'Ramiro Paz', detalles: [{ ventaId: 'v6', motivoRechazo: 'Local cerrado' }] })
        : url.endsWith('/Ventas/v6')
          ? Promise.resolve({ venta: { id: 'v6', observaciones: 'Tocar timbre del costado.' }, detalles: [], bultos: [] })
          : Promise.reject(new Error(`sin respuesta: ${url}`)),
    )
  })

  it('does not request the venta detail when the user cannot read ventas (GET /Ventas/{id} needs MOD_VENTAS:Read)', async () => {
    permisos({ module: 'MOD_VIAJES', canRead: true })
    pintar()
    expect(await screen.findByText('Motivo: Local cerrado')).toBeTruthy()
    expect(screen.getByText('Ramiro Paz (chofer)')).toBeTruthy()
    expect(urls().some((u) => u.includes('/Ventas/'))).toBe(false)
  })

  it('keeps asking for the venta detail and shows the observations when the user can read ventas', async () => {
    permisos({ module: 'MOD_VENTAS', canRead: true })
    pintar()
    await waitFor(() => expect(screen.getByText('Observaciones: Tocar timbre del costado.')).toBeTruthy())
    expect(urls().filter((u) => u.endsWith('/Ventas/v6'))).toHaveLength(1)
  })
})
