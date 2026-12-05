import React from 'react'
import { act, renderHook, waitFor } from '@testing-library/react-native'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { ApiError } from '@/core/api/client'
import { useComisionEstimada } from '../hooks/useComisionEstimada'
import type { LineaCarrito } from '../lib/carrito'

const mockPost = jest.fn()
jest.mock('@/core/api/client', () => ({
  ...jest.requireActual('@/core/api/client'),
  api: { post: (...a: unknown[]) => mockPost(...a) },
}))

const linea = (cantidad: number) => ({ productoId: 'p1', producto: { id: 'p1', precio: 100 }, cantidad, descuentoPct: 0 }) as unknown as LineaCarrito
const SIMULACION = { comisionActiva: true, montoCobro: 1000, montoComision: 50, porcentajePonderado: 5, esMixta: false, lineas: [] }

// Como la app: una sola reintentada por defecto (el retardo en cero para no esperar en el test).
function montar(lineas: LineaCarrito[]) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: 1, retryDelay: 0 } } })
  const wrapper = ({ children }: { children: React.ReactNode }) => <QueryClientProvider client={qc}>{children}</QueryClientProvider>
  return renderHook(({ l }: { l: LineaCarrito[] }) => useComisionEstimada(l, 0), { wrapper, initialProps: { l: lineas } })
}
const ESPERA = { timeout: 3000 }

beforeEach(() => mockPost.mockReset())

describe('BT-05 · "Tu comisión estimada" sin permiso de simulación', () => {
  it('un 403 oculta la estimación (null) y no se reintenta: un permiso que falta no se arregla pidiendo de nuevo', async () => {
    mockPost.mockRejectedValue(new ApiError(403, 'No tenés permisos para esta acción.'))
    const { result } = montar([linea(1)])
    await waitFor(() => expect(mockPost).toHaveBeenCalledTimes(1), ESPERA)
    await act(async () => { await new Promise((r) => setTimeout(r, 100)) })
    expect(mockPost).toHaveBeenCalledTimes(1)
    expect(result.current).toBeNull()
  })

  it('tras un 403 no vuelve a pedir cuando el carrito cambia', async () => {
    mockPost.mockRejectedValue(new ApiError(403, 'No tenés permisos para esta acción.'))
    const { result, rerender } = montar([linea(1)])
    await waitFor(() => expect(mockPost).toHaveBeenCalledTimes(1), ESPERA)
    rerender({ l: [linea(2)] })
    await act(async () => { await new Promise((r) => setTimeout(r, 900)) })
    expect(mockPost).toHaveBeenCalledTimes(1)
    expect(result.current).toBeNull()
  })

  it('otros errores siguen como hoy: se reintenta una vez y la estimación queda oculta', async () => {
    mockPost.mockRejectedValue(new ApiError(500, 'Error interno del servidor. Intentá más tarde.'))
    const { result } = montar([linea(1)])
    await waitFor(() => expect(mockPost).toHaveBeenCalledTimes(2), ESPERA)
    expect(result.current).toBeNull()
  })

  it('con permiso devuelve el monto que calcula el servidor', async () => {
    mockPost.mockResolvedValue(SIMULACION)
    const { result } = montar([linea(1)])
    await waitFor(() => expect(result.current).toBe(50), ESPERA)
  })
})
