import React from 'react'
import { act, renderHook as renderizar, waitFor } from '@testing-library/react-native'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { api } from '@/core/api/client'
import { useDireccionEntregaVenta } from '../hooks/useDireccionEntregaVenta'
import { aAutoguardado, type Cabecera } from '../lib/payload'
import { datosDeDireccion, erroresDeDireccion, FORM_DIRECCION_VACIO } from '@/features/clientes/lib/direccion'
import { direccionInicial } from '../lib/direccionEntrega'

jest.mock('@/core/api/client', () => ({ ...jest.requireActual('@/core/api/client'), api: { get: jest.fn(), post: jest.fn() } }))
const mockGet = api.get as jest.Mock
const mockPost = api.post as jest.Mock
const A = { id: 'a', nombre: 'Local', direccion: 'Güemes 1', esPrincipal: false }
const B = { id: 'b', nombre: 'Depósito', direccion: 'Alem 2', esPrincipal: true }
const renderHook = <T,>(f: () => T) => renderizar(f, {
  wrapper: ({ children }: { children: React.ReactNode }) =>
    React.createElement(QueryClientProvider, { client: new QueryClient({ defaultOptions: { queries: { retry: false } } }) }, children),
})

describe('useDireccionEntregaVenta', () => {
  beforeEach(() => { mockGet.mockReset(); mockPost.mockReset(); mockGet.mockResolvedValue([A, B]) })

  it('preselects the main address', async () => {
    const { result } = renderHook(() => useDireccionEntregaVenta('c1'))
    await waitFor(() => expect(result.current.id).toBe('b'))
    expect(result.current.elegida?.nombre).toBe('Depósito')
  })

  it('picking another changes the id that travels', async () => {
    const { result } = renderHook(() => useDireccionEntregaVenta('c1'))
    await waitFor(() => expect(result.current.id).toBe('b'))
    act(() => result.current.elegir('a'))
    expect(result.current.id).toBe('a')
  })

  it('adding a new address selects it', async () => {
    mockPost.mockResolvedValue('nueva')
    const { result } = renderHook(() => useDireccionEntregaVenta('c1'))
    await waitFor(() => expect(result.current.id).toBe('b'))
    mockGet.mockResolvedValue([A, B, { id: 'nueva', nombre: 'Sucursal', direccion: 'Alem 100', esPrincipal: false, sinUbicar: true }])
    let ok = false
    await act(async () => { ok = await result.current.agregar({ ...FORM_DIRECCION_VACIO, nombre: 'Sucursal', direccion: 'Alem 100', localidad: 'Batán' }) })
    expect(ok).toBe(true)
    expect(mockPost).toHaveBeenCalledWith('/api/v1/socios-comerciales/c1/direcciones', expect.objectContaining({ nombre: 'Sucursal', direccion: 'Alem 100', localidad: 'Batán' }))
    await waitFor(() => expect(result.current.id).toBe('nueva'))
  })

  it('keeps the server message when saving fails and selects nothing', async () => {
    mockPost.mockRejectedValue(new Error('boom'))
    const { result } = renderHook(() => useDireccionEntregaVenta('c1'))
    await waitFor(() => expect(result.current.id).toBe('b'))
    let ok = true
    await act(async () => { ok = await result.current.agregar({ ...FORM_DIRECCION_VACIO, nombre: 'x', direccion: 'y', localidad: 'z' }) })
    expect(ok).toBe(false)
    expect(result.current.errorAlAgregar).toBeTruthy()
    expect(result.current.id).toBe('b')
  })
})

describe('direccionInicial (S9, S14)', () => {
  const lista = [A, B] as never
  it('uses the main one when nothing was stored', () => expect(direccionInicial(lista)).toEqual({ id: 'b', guardadaInactiva: false }))
  it('keeps the stored one while it is still active', () => expect(direccionInicial(lista, 'a')).toEqual({ id: 'a', guardadaInactiva: false }))
  it('falls back to the main one and flags it when the stored one is gone', () => expect(direccionInicial(lista, 'zzz')).toEqual({ id: 'b', guardadaInactiva: true }))
})

describe('direccion form', () => {
  it('requires name, street and locality', () => expect(Object.keys(erroresDeDireccion(FORM_DIRECCION_VACIO)).sort()).toEqual(['direccion', 'localidad', 'nombre']))
  it('omits the optional fields when empty', () => {
    const d = datosDeDireccion({ ...FORM_DIRECCION_VACIO, nombre: 'N', direccion: 'D', localidad: 'L' })
    expect(d).toMatchObject({ nombre: 'N', direccion: 'D', localidad: 'L' })
    expect(d.telefono).toBeUndefined()
  })
})

describe('payload', () => {
  const cab = (extra: Partial<Cabecera> = {}) => ({ metodoEntrega: 1, fecha: null, flete: 0, observaciones: '', ...extra }) as Cabecera
  it('sends direccionEntregaId in the draft body when there is one, and nothing otherwise', () => {
    expect(aAutoguardado([], 0, cab({ direccionEntregaId: 'a' })).direccionEntregaId).toBe('a')
    expect(aAutoguardado([], 0, cab()).direccionEntregaId).toBeUndefined()
  })
})
