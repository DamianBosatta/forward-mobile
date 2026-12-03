import React from 'react'
import { act, renderHook, waitFor } from '@testing-library/react-native'
import { QueryClient, QueryClientProvider, onlineManager } from '@tanstack/react-query'
import { useCobrarParadaCobro, useNoCobrarParadaCobro } from '../api'
import { api } from '@/core/api/client'
import { esSinRespuesta } from '@/core/api/errores'

/**
 * MR-03 (audit 10): the stop's cobro and "No cobré" fail at once without signal instead of pausing. Rule
 * (plan-mejoras-auditoria-10, MR-03): "para las acciones que importan (iniciar y cerrar viaje, anular, cobros) usar
 * `networkMode: 'always'` y mostrar el error de red en el acto". The console (`ParadasCobro`) takes that "no answer"
 * error and puts the action in its own queue with the same key ("Esperando señal"); a paused mutation would instead
 * leave the button busy until the signal comes back and be lost when the app closes.
 */
jest.mock('@/core/api/client', () => ({
  ...jest.requireActual('@/core/api/client'),
  api: { get: jest.fn(), post: jest.fn() },
  API_URL: 'x',
}))

const mockPost = api.post as jest.Mock
let qc: QueryClient
const wrapper = ({ children }: { children: React.ReactNode }) => <QueryClientProvider client={qc}>{children}</QueryClientProvider>
const enPausa = () => qc.getMutationCache().getAll().filter((m) => m.state.isPaused)
const DESTINO = { hojaDeRutaId: 'h1', paradaCobroId: 'pc1' }

beforeEach(() => {
  jest.clearAllMocks()
  qc = new QueryClient({ defaultOptions: { mutations: { retry: false } } })
  onlineManager.setOnline(false)
})
afterEach(() => onlineManager.setOnline(true))

describe.each([
  ['useCobrarParadaCobro', () => useCobrarParadaCobro(), { claveIdempotencia: 'mobile-k1', lineas: [] }, '/api/v1/Logistica/hojas-ruta/h1/paradas-cobro/pc1/cobrar'],
  ['useNoCobrarParadaCobro', () => useNoCobrarParadaCobro(), { motivo: 'NoEstaba' }, '/api/v1/Logistica/hojas-ruta/h1/paradas-cobro/pc1/no-cobrada'],
] as Array<[string, () => { mutateAsync: unknown; isError: boolean }, object, string]>)('%s sin señal', (_nombre, usar, cuerpo, url) => {
  it('sale en el acto con un error "sin respuesta" (el que la consola encola), sin quedar en pausa', async () => {
    mockPost.mockRejectedValue(new TypeError('Network request failed'))
    const { result } = renderHook(usar, { wrapper })
    let error: unknown = null
    await act(async () => {
      await (result.current.mutateAsync as (v: unknown) => Promise<unknown>)({ ...DESTINO, cuerpo }).catch((e: unknown) => { error = e })
    })
    expect(mockPost).toHaveBeenCalledWith(url, cuerpo)
    expect(esSinRespuesta(error)).toBe(true)
    await waitFor(() => expect(result.current.isError).toBe(true))
    expect(enPausa()).toHaveLength(0)

    // Al volver la señal no se manda solo: lo manda la cola de la consola, una vez.
    act(() => onlineManager.setOnline(true))
    await act(async () => { await new Promise((r) => setTimeout(r, 50)) })
    expect(mockPost).toHaveBeenCalledTimes(1)
  })
})
