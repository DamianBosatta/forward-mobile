import React from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native'
import { useAuthStore } from '@/core/auth/store/auth.store'
import { themeColors, useThemeStore } from '@/libs/theme'
import type { VentaPreparacion } from '@/libs/api-client/logistica'
import { ApiError } from '@/core/api/client'
import { PedidoPorPrepararDetalle } from '../PedidoPorPrepararDetalle'

const mockGet = jest.fn()
jest.mock('@/core/api/client', () => ({
  ...jest.requireActual('@/core/api/client'),
  API_URL: 'http://api.test',
  api: { get: (url: string) => mockGet(url) },
}))

const pedido = {
  id: 'v1', codigoPedido: 'A00417', clienteNombre: 'Autoservicio Carlos', vendedorNombre: 'Ana', direccion: 'Juan B. Justo 6376',
  estado: 2, metodoEntrega: 1, metodoEntregaNombre: 'LogisticaPropia', fechaEntrega: '2026-10-05T13:00:00Z', itemsCount: 1,
} as unknown as VentaPreparacion

const permisos = (...p: { module: string; canRead?: boolean }[]) =>
  useAuthStore.setState({ user: { id: 'u9', username: 'ramiro', roles: [], depositoId: 'd1', permissions: p } } as never)
const AVISO_VIEJO = 'Solo para ver cómo va. Preparar y armar la ruta se hace en la web.'
const AVISO_UNICO = 'Solo para ver cómo va. Los productos se ven en la web, y ahí también se prepara y se arma la ruta.'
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

  it('without MOD_VENTAS:Read shows one notice that says both things', () => {
    permisos({ module: 'MOD_VIAJES', canRead: true })
    pintar()
    expect(screen.getAllByText(/en la web/)).toHaveLength(1)
    expect(screen.getByText(AVISO_UNICO)).toBeTruthy()
    expect(screen.queryByText(AVISO_VIEJO)).toBeNull()
    expect(screen.queryByText('Los productos de este pedido se ven en la web.')).toBeNull()
  })

  it('keeps requesting the venta and shows lines and observations with MOD_VENTAS:Read', async () => {
    permisos({ module: 'MOD_VENTAS', canRead: true })
    pintar()
    await waitFor(() => expect(screen.getByText('Dejar en portería.')).toBeTruthy())
    expect(screen.getByText('Lavandina Ayudín Clásica 2 L')).toBeTruthy()
    expect(screen.getByText(AVISO_VIEJO)).toBeTruthy()
    expect(screen.queryByText(AVISO_UNICO)).toBeNull()
    expect(screen.getAllByText(/en la web/)).toHaveLength(1)
    expect(urls().filter((u) => u.endsWith('/Ventas/v1'))).toHaveLength(1)
  })

  it('offers Reintentar when the lines fail for a server or network reason, and retries the same request', async () => {
    permisos({ module: 'MOD_VENTAS', canRead: true })
    mockGet.mockImplementation(() => Promise.reject(new ApiError(500, 'boom')))
    pintar()
    const reintentar = await screen.findByText('Reintentar')
    expect(screen.queryByText('Sin acceso')).toBeNull()
    const antes = urls().filter((u) => u.endsWith('/Ventas/v1')).length
    fireEvent.press(reintentar)
    await waitFor(() => expect(urls().filter((u) => u.endsWith('/Ventas/v1')).length).toBe(antes + 1))
  })

  it('on a 403 explains the user has no access and offers no retry', async () => {
    permisos({ module: 'MOD_VENTAS', canRead: true })
    mockGet.mockImplementation(() => Promise.reject(new ApiError(403, 'Forbidden')))
    pintar()
    await waitFor(() => expect(screen.getByText(/No tenés acceso a las líneas/)).toBeTruthy())
    expect(screen.queryByText('Reintentar')).toBeNull()
  })
})
