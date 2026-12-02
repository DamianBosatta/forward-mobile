import React from 'react'
import { act, renderHook } from '@testing-library/react-native'
import { QueryClient, QueryClientProvider, onlineManager } from '@tanstack/react-query'
import { useFinalizarHojaRuta, useIniciarHojaRuta } from '../logistica'
import { api } from '@/core/api/client'

/**
 * MR-03 (audit 10): starting and closing a trip can fail at once without signal instead of pausing (the pattern of
 * `useCrearEvento`). Rule (plan-mejoras-auditoria-10, MR-03): "iniciar y cerrar viaje [...] usar `networkMode:
 * 'always'` y mostrar el error de red en el acto". Without the option they still wait for the network like the rest.
 */
jest.mock('@/core/api/client', () => ({ api: { get: jest.fn(), post: jest.fn() }, API_URL: 'x' }))

const mockPost = api.post as jest.Mock
let qc: QueryClient
const wrapper = ({ children }: { children: React.ReactNode }) => <QueryClientProvider client={qc}>{children}</QueryClientProvider>
const enPausa = () => qc.getMutationCache().getAll().filter((m) => m.state.isPaused)

beforeEach(() => {
  jest.clearAllMocks()
  qc = new QueryClient({ defaultOptions: { mutations: { retry: false } } })
  onlineManager.setOnline(false)
})
afterEach(() => onlineManager.setOnline(true))

describe.each([
  ['useIniciarHojaRuta', () => useIniciarHojaRuta, '/api/v1/Logistica/hojas-ruta/h1/iniciar'],
  ['useFinalizarHojaRuta', () => useFinalizarHojaRuta, '/api/v1/Logistica/hojas-ruta/h1/finalizar'],
] as const)('%s sin red', (_nombre, hook, url) => {
  it('por defecto la mutación queda en pausa hasta que vuelve la red (como el resto)', async () => {
    mockPost.mockResolvedValue(undefined)
    const usar = hook()
    const { result } = renderHook(() => usar(), { wrapper })
    act(() => { void result.current.mutateAsync('h1') })
    await act(async () => { await new Promise((r) => setTimeout(r, 50)) })
    expect(result.current.isPaused).toBe(true)
    expect(mockPost).not.toHaveBeenCalled()
  })

  it('con networkMode "always" sale en el acto y el error de red rechaza sin dejar nada en pausa', async () => {
    mockPost.mockRejectedValue(new TypeError('Network request failed'))
    const usar = hook()
    const { result } = renderHook(() => usar({ networkMode: 'always' }), { wrapper })
    let resultado = 'pendiente'
    await act(async () => {
      await result.current.mutateAsync('h1').then(() => { resultado = 'ok' }, () => { resultado = 'rechazada' })
    })
    expect(resultado).toBe('rechazada')
    expect(mockPost).toHaveBeenCalledWith(url)
    expect(enPausa()).toHaveLength(0)
  })
})
