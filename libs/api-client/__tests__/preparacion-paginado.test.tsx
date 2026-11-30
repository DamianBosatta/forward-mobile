import React from 'react'
import { act, renderHook, waitFor } from '@testing-library/react-native'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { api } from '@/core/api/client'
import { pickingKeys, useTableroPreparacion, useVentasParaPreparacion } from '../logistica'

jest.mock('@/core/api/client', () => ({ api: { get: jest.fn(), post: jest.fn() }, API_URL: 'x' }))

const mockGet = api.get as jest.Mock
let qc: QueryClient
const wrapper = ({ children }: { children: React.ReactNode }) => <QueryClientProvider client={qc}>{children}</QueryClientProvider>
const pagina = (estado: number, page: number, hasNextPage: boolean, totalCount = 3) => ({
  items: [{ id: `v-${estado}-${page}` }], page, pageSize: 50, totalCount, totalPages: hasNextPage ? page + 1 : page, hasNextPage,
})
const consulta = (url: string) => new URLSearchParams(url.split('?')[1])

beforeEach(() => {
  jest.clearAllMocks()
  qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
})
afterEach(() => qc.clear())

const filtros = { fechaDesde: '2026-11-29', fechaHasta: '2026-11-29', metodoEntrega: 1, vendedorId: 'ven-1', depositoId: 'dep-1' }

describe('useTableroPreparacion (F505: el tablero por tandas, ruta paginada)', () => {
  it('cada columna pide su estado a la ruta paginada (página 1, tanda de 50, mismos filtros) y trae su total del servidor', async () => {
    mockGet.mockImplementation((url: string) => Promise.resolve(pagina(Number(consulta(url).get('estado')), 1, false, 7)))
    const { result } = renderHook(() => useTableroPreparacion(filtros, { activa: false }), { wrapper })
    await waitFor(() => expect(result.current.isLoading).toBe(false))

    const urls = mockGet.mock.calls.map(([u]) => u as string)
    expect(urls).toHaveLength(4)
    urls.forEach((u) => expect(u.startsWith('/api/v1/Logistica/ventas-para-preparacion/paginado?')).toBe(true))
    expect(urls.map((u) => consulta(u).get('estado')).sort()).toEqual(['2', '3', '4', '7'])
    const q = consulta(urls[0])
    expect(q.get('pageNumber')).toBe('1')
    expect(q.get('pageSize')).toBe('50')
    expect(q.get('FechaDesde')).toBe('2026-11-29')
    expect(q.get('FechaHasta')).toBe('2026-11-29')
    expect(q.get('MetodoEntrega')).toBe('1')
    expect(q.get('VendedorId')).toBe('ven-1')
    expect(q.get('DepositoId')).toBe('dep-1')

    const { aPreparar, enPreparacion, empacados, noEntregado } = result.current.columnas
    expect(aPreparar.items.map((v) => v.id)).toEqual(['v-2-1'])
    expect(enPreparacion.items.map((v) => v.id)).toEqual(['v-3-1'])
    expect(empacados.items.map((v) => v.id)).toEqual(['v-4-1'])
    expect(noEntregado.items.map((v) => v.id)).toEqual(['v-7-1'])
    expect(aPreparar.total).toBe(7)
    expect(aPreparar.hayMas).toBe(false)
    // Las columnas cuelgan de pickingKeys.all: la regla central que refresca el tablero también las alcanza.
    expect(qc.getQueryCache().findAll({ queryKey: pickingKeys.all })).toHaveLength(4)
  })

  it('"ver más" suma la tanda siguiente de esa columna, en orden; sin más páginas no pide nada', async () => {
    mockGet.mockImplementation((url: string) => {
      const q = consulta(url)
      const estado = Number(q.get('estado'))
      const page = Number(q.get('pageNumber'))
      return Promise.resolve(pagina(estado, page, estado === 2 && page === 1))
    })
    const { result } = renderHook(() => useTableroPreparacion(filtros, { activa: false }), { wrapper })
    await waitFor(() => expect(result.current.columnas.aPreparar.hayMas).toBe(true))
    expect(mockGet).toHaveBeenCalledTimes(4)

    act(() => { result.current.columnas.aPreparar.verMas() })
    await waitFor(() => expect(result.current.columnas.aPreparar.items.map((v) => v.id)).toEqual(['v-2-1', 'v-2-2']))
    const ultima = consulta(mockGet.mock.calls[4][0] as string)
    expect(ultima.get('estado')).toBe('2')
    expect(ultima.get('pageNumber')).toBe('2')
    expect(result.current.columnas.aPreparar.hayMas).toBe(false)

    act(() => { result.current.columnas.aPreparar.verMas(); result.current.columnas.empacados.verMas() })
    await act(async () => { await new Promise((r) => setTimeout(r, 20)) })
    expect(mockGet).toHaveBeenCalledTimes(5)
  })
})

describe('useVentasParaPreparacion (la lista plana, sin cambios)', () => {
  it('sigue pidiendo la ruta plana con los mismos filtros', async () => {
    mockGet.mockResolvedValue([])
    const { result } = renderHook(() => useVentasParaPreparacion(filtros, { activa: false }), { wrapper })
    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    const url = mockGet.mock.calls[0][0] as string
    expect(url.startsWith('/api/v1/Logistica/ventas-para-preparacion?')).toBe(true)
    const q = consulta(url)
    expect(q.get('FechaDesde')).toBe('2026-11-29')
    expect(q.get('DepositoId')).toBe('dep-1')
    expect(q.get('estado')).toBeNull()
    expect(q.get('pageNumber')).toBeNull()
  })
})
