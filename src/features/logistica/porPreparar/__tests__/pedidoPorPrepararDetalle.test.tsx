import React from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor } from '@testing-library/react-native'
import { useAuthStore } from '@/features/auth/store/auth.store'
import { themeColors, useThemeStore } from '@/libs/theme'
import type { VentaPreparacion } from '@/libs/api-client/logistica'
import { PedidoPorPrepararDetalle } from '../PedidoPorPrepararDetalle'

const mockGet = jest.fn()
jest.mock('@/core/api/client', () => ({
  API_URL: 'http://api.test',
  api: { get: (url: string) => mockGet(url) },
}))

const pedido = {
  id: 'v1', codigoPedido: 'A00417', clienteNombre: 'Autoservicio Carlos', vendedorNombre: 'Ana', direccion: 'Juan B. Justo 6376',
  estado: 2, metodoEntrega: 1, metodoEntregaNombre: 'LogisticaPropia', fechaEntrega: '2026-10-05T13:00:00Z', itemsCount: 1,
} as unknown as VentaPreparacion

const permisos = (...p: { module: string; canRead?: boolean }[]) =>
  useAuthStore.setState({ user: { id: 'u9', username: 'ramiro', roles: [], depositoId: 'd1', permissions: p } } as never)
const urls = () => mockGet.mock.calls.map(([u]) => String(u))

function pintar() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(<QueryClientProvider client={qc}><PedidoPorPrepararDetalle pedido={pedido} /></QueryClientProvider>)
}

describe.each(Object.keys(themeColors) as Array<keyof typeof themeColors>)('PedidoPorPrepararDetalle (%s)', (esquema) => {
  beforeEach(() => {
    useThemeStore.setState({ mode: esquema } as never)
    mockGet.mockReset()
    mockGet.mockImplementation((url: string) =>
      url.endsWith('/Ventas/v1')
        ? Promise.resolve({ venta: { id: 'v1', observaciones: 'Dejar en portería.' }, detalles: [{ id: 'd1', productoNombre: 'Lavandina Ayudín Clásica 2 L', cantidad: 60 }], bultos: [] })
        : Promise.reject(new Error(`sin respuesta: ${url}`)),
    )
  })

  it('does not request the venta without MOD_VENTAS:Read and still renders what the board item has', () => {
    permisos({ module: 'MOD_VIAJES', canRead: true })
    pintar()
    expect(screen.getByText('Pedido A00417')).toBeTruthy()
    expect(screen.getByText('Juan B. Justo 6376')).toBeTruthy()
    expect(screen.queryByText('No se pudieron cargar las líneas del pedido.')).toBeNull()
    expect(urls().some((u) => u.includes('/Ventas/'))).toBe(false)
  })

  it('keeps requesting the venta and shows lines and observations with MOD_VENTAS:Read', async () => {
    permisos({ module: 'MOD_VENTAS', canRead: true })
    pintar()
    await waitFor(() => expect(screen.getByText('Dejar en portería.')).toBeTruthy())
    expect(urls().filter((u) => u.endsWith('/Ventas/v1'))).toHaveLength(1)
  })
})
