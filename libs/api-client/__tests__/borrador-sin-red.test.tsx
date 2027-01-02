import React from 'react'
import { act, renderHook, waitFor } from '@testing-library/react-native'
import { QueryClientProvider, onlineManager, type QueryClient } from '@tanstack/react-query'
import { crearQueryClient } from '@/core/query/queryClient'
import { api } from '@/core/api/client'
import { useIniciarBorradorVenta } from '../ventas'

jest.mock('@/core/api/client', () => ({ ...jest.requireActual('@/core/api/client'), api: { get: jest.fn(), post: jest.fn() } }))

const mockPost = api.post as jest.Mock
let qc: QueryClient
const wrapper = ({ children }: { children: React.ReactNode }) => <QueryClientProvider client={qc}>{children}</QueryClientProvider>

beforeEach(() => {
  jest.clearAllMocks()
  qc = crearQueryClient()
  onlineManager.setOnline(false)
})
afterEach(() => { onlineManager.setOnline(true); qc.clear() })

it('el borrador de la venta espera la señal y nace una sola vez al volver', async () => {
  mockPost.mockResolvedValue({ ventaId: 'v1', version: 1 })
  const { result } = renderHook(() => useIniciarBorradorVenta(), { wrapper })
  let creado: unknown
  act(() => { void result.current.mutateAsync({ clienteId: 'c', depositoId: 'd' }).then((r) => { creado = r }) })
  await waitFor(() => expect(result.current.isPaused).toBe(true))
  expect(mockPost).not.toHaveBeenCalled()

  await act(async () => { onlineManager.setOnline(true); await qc.resumePausedMutations() })
  await waitFor(() => expect(creado).toEqual({ ventaId: 'v1', version: 1 }))
  expect(mockPost).toHaveBeenCalledTimes(1)
})
