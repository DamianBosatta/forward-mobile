import React from 'react'
import { renderHook, waitFor } from '@testing-library/react-native'
import { dehydrate, hydrate, QueryClientProvider } from '@tanstack/react-query'
import { api } from '@/libs/api-client'
import { crearQueryClient, opcionesDePersistencia } from '@/core/query/queryClient'
import { SIN_DEPOSITO_DE_SESION } from '@/core/api/depositoSesion'
import { useAuthStore } from '@/features/auth/store/auth.store'
import { CLAVE_CATALOGO, claveCatalogo, useCatalogoVenta } from '../hooks/useCatalogoVenta'
import { elegirDepositoDeSesion, limpiarDepositoDeSesion } from '@/features/deposito-sesion'
import { useDepositoElegidoStore } from '../hooks/useDepositoDeVenta'
import { producto } from '../__testing__/producto'

jest.mock('@/libs/api-client', () => ({ api: { get: jest.fn() }, productosKeys: { all: ['productos'] } }))
const get = api.get as jest.Mock

const PROPIO = '11111111-1111-4111-8111-111111111111'
const OTRO = '22222222-2222-4222-8222-222222222222'

let qc: ReturnType<typeof crearQueryClient>
const wrapper = ({ children }: { children: React.ReactNode }) => <QueryClientProvider client={qc}>{children}</QueryClientProvider>
const guardadas = () => dehydrate(qc, opcionesDePersistencia).queries.map((q) => JSON.stringify(q.queryKey))
const urls = () => get.mock.calls.map(([u]) => String(u))

beforeEach(() => {
  qc = crearQueryClient({ retry: false })
  // Quien ve todos los depósitos: sin `depositoId` el servidor suma el stock de todos.
  useAuthStore.setState({ user: { id: 'u', roles: [], depositoId: PROPIO, permissions: [{ module: 'CAP_VER_TODOS_LOS_DEPOSITOS', canRead: true }] } as never })
  useDepositoElegidoStore.setState({ elegido: null })
  get.mockReset()
  get.mockResolvedValue({ items: [producto({ id: 'p1' })], hasNextPage: false })
})
afterEach(() => {
  useDepositoElegidoStore.setState({ elegido: null })
  limpiarDepositoDeSesion()
})

describe('el catálogo de la venta se pide siempre con el depósito de la venta', () => {
  it('con el depósito propio manda depositoId y su clave lo lleva (no se reusa el stock sumado)', async () => {
    const { result } = renderHook(() => useCatalogoVenta(''), { wrapper })
    await waitFor(() => expect(result.current.cargado).toBe(true))
    expect(urls().every((u) => u.includes(`depositoId=${PROPIO}`))).toBe(true)
    expect(get).toHaveBeenCalledWith(expect.any(String), SIN_DEPOSITO_DE_SESION)
    expect(qc.getQueryCache().getAll().map((q) => q.queryKey)).toContainEqual([...CLAVE_CATALOGO, PROPIO])
    expect(qc.getQueryData(CLAVE_CATALOGO)).toBeUndefined()
  })

  it('admin con depósito de perfil y otro en la sesión: la URL y la clave llevan el de la sesión, nunca el del perfil', async () => {
    elegirDepositoDeSesion('u', OTRO)
    const { result } = renderHook(() => useCatalogoVenta(''), { wrapper })
    await waitFor(() => expect(result.current.cargado).toBe(true))
    expect(urls().every((u) => u.includes(`depositoId=${OTRO}`) && !u.includes(PROPIO))).toBe(true)
    expect(qc.getQueryCache().getAll().map((q) => q.queryKey)).toContainEqual([...CLAVE_CATALOGO, OTRO])
    expect(qc.getQueryCache().getAll().map((q) => q.queryKey)).not.toContainEqual([...CLAVE_CATALOGO, PROPIO])
  })

  it('la búsqueda al servidor también lleva el depósito', async () => {
    get.mockImplementation(async (u: string) => {
      if (String(u).includes('SearchTerm=')) return { items: [producto({ id: 'p1' })], hasNextPage: false }
      throw new Error('sin catálogo')
    })
    renderHook(() => useCatalogoVenta('lavanda'), { wrapper })
    await waitFor(() => expect(urls().some((u) => u.includes('SearchTerm=lavanda'))).toBe(true))
    expect(urls().filter((u) => u.includes('SearchTerm=')).every((u) => u.includes(`depositoId=${PROPIO}`))).toBe(true)
  })

  it('el catálogo del depósito propio se sigue guardando en el teléfono', async () => {
    const { result } = renderHook(() => useCatalogoVenta(''), { wrapper })
    await waitFor(() => expect(result.current.cargado).toBe(true))
    expect(guardadas()).toContain(JSON.stringify(claveCatalogo(PROPIO)))
  })

  it('un depósito elegido para una sola venta sigue pidiéndose con su depositoId y sin guardarse', async () => {
    useDepositoElegidoStore.setState({ elegido: OTRO })
    const { result } = renderHook(() => useCatalogoVenta(''), { wrapper })
    await waitFor(() => expect(result.current.cargado).toBe(true))
    expect(urls().every((u) => u.includes(`depositoId=${OTRO}`))).toBe(true)
    expect(guardadas()).not.toContain(JSON.stringify(claveCatalogo(OTRO)))
  })

  it('un catálogo guardado por la versión vieja (clave sin depósito, stock sumado) no se muestra', async () => {
    qc.setQueryData(CLAVE_CATALOGO, { items: [producto({ id: 'sumado', disponible: 8 })], truncado: false })
    const viejo = dehydrate(qc, { shouldDehydrateQuery: () => true })
    qc = crearQueryClient({ retry: false })
    hydrate(qc, viejo)
    const { result } = renderHook(() => useCatalogoVenta(''), { wrapper })
    await waitFor(() => expect(result.current.cargado).toBe(true))
    expect(result.current.productos.map((p) => p.id)).toEqual(['p1'])
    expect(qc.getQueryData(CLAVE_CATALOGO)).toBeUndefined()
  })
})
