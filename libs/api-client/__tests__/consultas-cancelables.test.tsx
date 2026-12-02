import React from 'react'
import { renderHook, waitFor } from '@testing-library/react-native'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { api } from '@/core/api/client'
import { useHojasDeRuta } from '../logistica'
import { useInfiniteCompras } from '../compras'
import { useLocalidades } from '../socios'

/**
 * MR-05 (audit 10): queries hand React Query's `signal` to `api.get`. Rule (plan-mejoras-auditoria-10, MR-05): "pasar
 * `signal` del `queryFn` a `api.get` [...] Test: al desmontar se aborta el pedido."
 */
jest.mock('@/core/api/client', () => ({ api: { get: jest.fn(), post: jest.fn() }, API_URL: 'x' }))

const mockGet = api.get as jest.Mock
let qc: QueryClient
const wrapper = ({ children }: { children: React.ReactNode }) => <QueryClientProvider client={qc}>{children}</QueryClientProvider>

/** The request never answers: what matters is what happens to it when the screen goes away. */
const sinRespuesta = () => new Promise(() => {})
const opcionesDelPedido = () => mockGet.mock.calls[0][1] as { signal?: AbortSignal; estadosEsperados?: number[] } | undefined

beforeEach(() => {
  jest.clearAllMocks()
  mockGet.mockImplementation(sinRespuesta)
  qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
})

describe('consultas que se cancelan al salir de la pantalla (MR-05)', () => {
  it.each([
    ['una lista simple (hojas de ruta)', () => useHojasDeRuta()],
    ['una lista paginada (compras)', () => useInfiniteCompras()],
    ['una consulta con opciones propias (localidades)', () => useLocalidades()],
  ])('%s: al desmontar se aborta el pedido', async (_nombre, hook) => {
    const { unmount } = renderHook(() => { hook() }, { wrapper })
    await waitFor(() => expect(mockGet).toHaveBeenCalledTimes(1))
    const signal = opcionesDelPedido()?.signal
    expect(signal).toBeDefined()
    expect(signal?.aborted).toBe(false)

    unmount()

    expect(signal?.aborted).toBe(true)
  })

  it('las opciones que ya mandaba la consulta siguen saliendo: los 400 y 404 de localidades son esperados', async () => {
    renderHook(() => useLocalidades(), { wrapper })
    await waitFor(() => expect(mockGet).toHaveBeenCalledTimes(1))
    expect(mockGet).toHaveBeenCalledWith('/api/v1/socios-comerciales/localidades', expect.objectContaining({ estadosEsperados: [400, 404] }))
  })
})
