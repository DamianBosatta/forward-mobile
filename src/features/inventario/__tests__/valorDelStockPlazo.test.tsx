import React from 'react'
import { renderHook, waitFor } from '@testing-library/react-native'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { api, REQUEST_TIMEOUT_MS } from '@/core/api/client'
import { useValorDelStockACosto } from '../hooks/useConsultasDeStock'

jest.mock('@/core/api/client', () => ({ ...jest.requireActual('@/core/api/client'), api: { get: jest.fn() } }))
const get = api.get as jest.Mock

let qc: QueryClient
function wrapper({ children }: { children: React.ReactNode }) {
  return <QueryClientProvider client={qc}>{children}</QueryClientProvider>
}

beforeEach(() => {
  qc = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } })
  get.mockReset()
  get.mockResolvedValue({ diasInmovilizado: 30, total: { valorCosto: 100 } })
})

describe('useValorDelStockACosto', () => {
  it('pide el reporte valorizado con el plazo de las escrituras (15 s), no con el de las lecturas comunes (10 s)', async () => {
    const { result } = renderHook(() => useValorDelStockACosto('todos', true), { wrapper })
    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(get).toHaveBeenCalledTimes(1)
    const [url, opciones] = get.mock.calls[0]
    expect(url).toContain('/api/v1/Reportes/stock/valorizado?DiasInmovilizado=30')
    expect(opciones).toEqual(expect.objectContaining({ plazoMs: REQUEST_TIMEOUT_MS }))
    expect(REQUEST_TIMEOUT_MS).toBe(15_000)
  })

  it('sin la capacidad de costos no se pide el reporte', async () => {
    renderHook(() => useValorDelStockACosto('todos', false), { wrapper })
    await new Promise((r) => setTimeout(r, 20))
    expect(get).not.toHaveBeenCalled()
  })
})
