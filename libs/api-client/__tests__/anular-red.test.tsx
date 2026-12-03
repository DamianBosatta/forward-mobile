import React from 'react'
import { act, renderHook, waitFor } from '@testing-library/react-native'
import { QueryClient, QueryClientProvider, onlineManager } from '@tanstack/react-query'
import { useAnularVenta, useConvertirPresupuesto } from '../ventas'
import { useAnularRecepcionCompra, useCancelarCompra } from '../compras'
import { api } from '@/core/api/client'
import { mensajeDeError } from '@/core/api/errores'

/**
 * MR-03 (audit 10): cancelling (anular) fails at once without signal instead of pausing until the network comes back.
 * Rule (plan-mejoras-auditoria-10, MR-03): "para las acciones que importan (iniciar y cerrar viaje, anular, cobros)
 * usar `networkMode: 'always'` y mostrar el error de red en el acto". Other mutations keep waiting for the network.
 */
jest.mock('@/core/api/client', () => ({
  ...jest.requireActual('@/core/api/client'),
  api: { get: jest.fn(), post: jest.fn(), delete: jest.fn() },
  API_URL: 'x',
}))

const mockDelete = api.delete as jest.Mock
const mockPost = api.post as jest.Mock
let qc: QueryClient
const wrapper = ({ children }: { children: React.ReactNode }) => <QueryClientProvider client={qc}>{children}</QueryClientProvider>
const enPausa = () => qc.getMutationCache().getAll().filter((m) => m.state.isPaused)
const sinRed = () => new TypeError('Network request failed')

beforeEach(() => {
  jest.clearAllMocks()
  qc = new QueryClient({ defaultOptions: { mutations: { retry: false } } })
  onlineManager.setOnline(false)
})
afterEach(() => onlineManager.setOnline(true))

describe.each([
  ['useAnularVenta', () => useAnularVenta(), mockDelete, { id: 'v1', version: 3, motivoAnulacion: 'Error de carga' }, '/api/v1/Ventas/v1'],
  ['useCancelarCompra', () => useCancelarCompra(), mockDelete, { id: 'c1', motivo: 'Error de carga' }, '/api/v1/Compras/c1/anular'],
  ['useAnularRecepcionCompra', () => useAnularRecepcionCompra(), mockPost, { id: 'c1', motivo: 'Error de carga', version: 2 }, '/api/v1/Compras/c1/anular-recepcion'],
] as Array<[string, () => { mutateAsync: unknown; isError: boolean }, jest.Mock, object, string]>)('%s sin red', (_nombre, usar, llamada, variables, url) => {
  it('sale en el acto y falla con el aviso de "Sin conexión", sin dejar nada en pausa', async () => {
    llamada.mockRejectedValue(sinRed())
    const { result } = renderHook(usar, { wrapper })
    let error: unknown = null
    await act(async () => {
      await (result.current.mutateAsync as (v: unknown) => Promise<unknown>)(variables).catch((e: unknown) => { error = e })
    })
    expect(llamada).toHaveBeenCalledWith(url, expect.anything())
    expect(mensajeDeError(error)).toBe('Sin conexión. Revisá tu red e intentá de nuevo.')
    await waitFor(() => expect(result.current.isError).toBe(true))
    expect(enPausa()).toHaveLength(0)
  })
})

it('las demás mutaciones siguen esperando la red (convertir presupuesto queda en pausa)', async () => {
  mockPost.mockResolvedValue(undefined)
  const { result } = renderHook(() => useConvertirPresupuesto(), { wrapper })
  act(() => { void (result.current.mutateAsync as (v: unknown) => Promise<unknown>)({ id: 'v1', version: 1 }).catch(() => undefined) })
  await act(async () => { await new Promise((r) => setTimeout(r, 50)) })
  expect(result.current.isPaused).toBe(true)
  expect(mockPost).not.toHaveBeenCalled()
})
