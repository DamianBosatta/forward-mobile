import React from 'react'
import { act, renderHook, waitFor } from '@testing-library/react-native'
import { QueryClient, QueryClientProvider, useQuery } from '@tanstack/react-query'
import { ApiError } from '@/core/api/client'
import { reintentarLecturas } from '../reintentarLecturas'

jest.mock('@/core/query/persistConfig', () => ({ mmkvPersister: { removeClient: jest.fn() } }))

const corte = () => Object.assign(new Error('Aborted'), { name: 'AbortError' })
let qc: QueryClient
beforeEach(() => { qc = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } }) })
afterEach(() => qc.clear())

/** Monta la consulta y guarda todos los estados por los que pasa. */
async function montar(clave: string, queryFn: () => Promise<unknown>) {
  const vistos: string[] = []
  const r = renderHook(() => useQuery({ queryKey: [clave], queryFn }), { wrapper: ({ children }: { children: React.ReactNode }) => <QueryClientProvider client={qc}>{children}</QueryClientProvider> })
  await act(async () => {})
  qc.getQueryCache().subscribe((e) => { vistos.push(`${e.query.state.status}/${e.query.state.fetchStatus}`) })
  return { ...r, vistos }
}

describe('reintentarLecturas', () => {
  it('una consulta colgada sin datos empieza de nuevo, sin pasar por "ni carga ni datos"', async () => {
    const pedir = jest.fn<Promise<unknown>, []>().mockReturnValueOnce(new Promise(() => {})).mockResolvedValue('nuevo')
    const { result, vistos } = await montar('colgada', pedir)
    await act(async () => { reintentarLecturas(qc) })
    await waitFor(() => expect(result.current.data).toBe('nuevo'))
    expect(pedir).toHaveBeenCalledTimes(2)
    expect(vistos).not.toContain('pending/idle')
  })

  it('vuelve a pedir lo que se cortó sin respuesta y conserva el dato guardado mientras tanto', async () => {
    qc.setQueryData(['vieja'], 'guardado', { updatedAt: 1 })
    let soltar: (v: string) => void = () => {}
    const pedir = jest.fn<Promise<unknown>, []>().mockRejectedValueOnce(corte()).mockReturnValueOnce(new Promise((r) => { soltar = r }))
    const { result } = await montar('vieja', pedir)
    await waitFor(() => expect(result.current.isError).toBe(true))
    await act(async () => { reintentarLecturas(qc) })
    expect(result.current.data).toBe('guardado')
    await act(async () => { soltar('fresco') })
    await waitFor(() => expect(result.current.data).toBe('fresco'))
    expect(pedir).toHaveBeenCalledTimes(2)
  })

  it('no toca lo que ya contestó ni lo que el servidor rechazó', async () => {
    const bien = jest.fn().mockResolvedValue(1)
    const rechazada = jest.fn().mockRejectedValue(new ApiError(403, 'No tenés permisos'))
    const a = await montar('bien', bien)
    const b = await montar('rechazada', rechazada)
    await waitFor(() => expect([a.result.current.isSuccess, b.result.current.isError]).toEqual([true, true]))
    await act(async () => { reintentarLecturas(qc) })
    expect(bien).toHaveBeenCalledTimes(1)
    expect(rechazada).toHaveBeenCalledTimes(1)
  })
})
