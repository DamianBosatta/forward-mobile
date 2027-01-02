import React from 'react'
import { act, renderHook } from '@testing-library/react-native'
import { QueryClient, QueryClientProvider, onlineManager } from '@tanstack/react-query'
import { useCrearEvento } from '../calendario'
import { api } from '@/core/api/client'
import { crearQueryClient } from '@/core/query/queryClient'

jest.mock('@/core/api/client', () => ({ ...jest.requireActual('@/core/api/client'), api: { get: jest.fn(), post: jest.fn() }, API_URL: 'x' }))

const mockPost = api.post as jest.Mock
const evento = { tipo: 'Manual', titulo: 't', fechaInicio: '2026-11-20', socioComercialId: 's', avisarDiasAntes: 0, visibilidad: 'Personal' } as const
let qc: QueryClient
const wrapper = ({ children }: { children: React.ReactNode }) => <QueryClientProvider client={qc}>{children}</QueryClientProvider>

beforeEach(() => {
  jest.clearAllMocks()
  qc = crearQueryClient({ retry: false })
  onlineManager.setOnline(false)
})
afterEach(() => {
  onlineManager.setOnline(true)
  qc.clear()
})

describe('useCrearEvento sin red', () => {
  it('por defecto sale en el acto y falla, como el resto de las mutaciones', async () => {
    mockPost.mockRejectedValue(new TypeError('Network request failed'))
    const { result } = renderHook(() => useCrearEvento(), { wrapper })
    let resultado = 'pendiente'
    await act(async () => {
      await result.current.mutateAsync(evento as never).then(() => { resultado = 'ok' }, () => { resultado = 'rechazada' })
    })
    expect(resultado).toBe('rechazada')
    expect(mockPost).toHaveBeenCalledTimes(1)
    expect(result.current.isPaused).toBe(false)
  })

  it('con networkMode "always" sale en el acto y el error de red rechaza sin dejar nada en pausa', async () => {
    mockPost.mockRejectedValue(new TypeError('Network request failed'))
    const { result } = renderHook(() => useCrearEvento({ networkMode: 'always' }), { wrapper })
    let resultado = 'pendiente'
    await act(async () => {
      await result.current.mutateAsync(evento as never).then(() => { resultado = 'ok' }, () => { resultado = 'rechazada' })
    })
    expect(resultado).toBe('rechazada')
    expect(mockPost).toHaveBeenCalledTimes(1)
    expect(qc.getMutationCache().getAll().filter((m) => m.state.isPaused)).toHaveLength(0)
  })
})
