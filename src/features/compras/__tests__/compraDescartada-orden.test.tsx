// Descartar la compra en pantalla y volver a entrar (S7). Lo básico está en compraDescartada.test.tsx.
import React from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { Alert } from 'react-native'
import { act, render, screen, userEvent, waitFor } from '@testing-library/react-native'
import { ApiError } from '@/core/api/client'
import { useAuthStore } from '@/core/auth/store/auth.store'
import { DEPOSITO_CENTRAL_ID } from '@/core/constants/depositos'
import { guardarBorrador, leerBorrador } from '@/core/borradores/almacen'
import { storage } from '@/core/utils/storage'
import { CompraNueva, CLAVE_COMPRA_EN_CURSO } from '../components/CompraNueva'

const mockGet = jest.fn()
const mockPost = jest.fn()
const mockPut = jest.fn()
jest.mock('@/core/realtime/stockEnVivo')
jest.mock('@/core/api/client', () => ({
  ...jest.requireActual('@/core/api/client'),
  api: { get: (...a: unknown[]) => mockGet(...a), post: (...a: unknown[]) => mockPost(...a), put: (...a: unknown[]) => mockPut(...a), postConSobre: jest.fn() },
}))
jest.mock('expo-router', () => ({ useRouter: () => ({ push: jest.fn(), replace: jest.fn(), back: jest.fn() }) }))
jest.mock('@/core/auth/RequirePermission', () => ({ usePermissions: () => ({ canDo: () => true }) }))
jest.mock('@/core/utils/useNetworkStatus', () => ({ useNetworkStatus: () => ({ isConnected: true }) }))
jest.setTimeout(20000)

const ESPERA = { timeout: 3000 }
const INACTIVA = 'Compra no encontrada o inactiva.'
const compra = (id: string) => ({ id, version: 10, proveedorId: 'p1', depositoId: DEPOSITO_CENTRAL_ID, gastosOperativos: 0, subtotalBrutoAmount: 0, descuentoTotalAmount: 0, detalles: [] })
const pantalla = (props: React.ComponentProps<typeof CompraNueva> = {}) =>
  render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><CompraNueva {...props} /></QueryClientProvider>)
const puntero = () => leerBorrador<{ compraId: string }>(CLAVE_COMPRA_EN_CURSO)?.valor.compraId
const proveedores = () => screen.findByRole('radio', { name: 'Insumos del Sur SA' }, ESPERA)

let descartada = false
const pasa = (ms: number) => act(() => new Promise<void>((r) => { setTimeout(r, ms) }))
beforeEach(() => {
  descartada = false
  mockPut.mockReset().mockResolvedValue({ compraId: 'c2', version: 11, message: 'ok' })
  storage.clearAll()
  useAuthStore.setState({ user: { id: 'u1', roles: ['Comprador'], permissions: [] } as never })
  mockPost.mockReset().mockImplementation((url: string) => { if (/descartar/.test(url)) descartada = true; return Promise.resolve(url === '/api/v1/Compras/borradores' ? { compraId: 'c2', version: 10, message: 'ok' } : true) })
  mockGet.mockReset().mockImplementation((url: string) => {
    // Así contesta el servidor un borrador de compra descartado: no lo devuelve.
    if (url === '/api/v1/Compras/muerta') return Promise.reject(new ApiError(404, INACTIVA))
    if (url === '/api/v1/Compras/c2') return descartada ? Promise.reject(new ApiError(404, INACTIVA)) : Promise.resolve({ ...compra('c2'), gastosOperativos: 500 })
    if (url.startsWith('/api/v1/socios-comerciales?')) return Promise.resolve({ items: [{ id: 'p1', razonSocial: 'Insumos del Sur SA', requiereCompletar: false }], totalCount: 1 })
    if (url.startsWith('/api/v1/socios-comerciales/')) return Promise.resolve({ id: 'p1', razonSocial: 'Insumos del Sur SA', condicionesDeCompraFaltantes: [] })
    if (url.startsWith('/api/v1/Productos/catalogo-stock?')) return Promise.resolve({ items: [], page: 1, totalCount: 0, hasNextPage: false })
    if (url === '/api/v1/Depositos') return Promise.resolve([{ id: DEPOSITO_CENTRAL_ID, nombre: 'Depósito Central' }])
    return Promise.reject(new Error(`GET inesperado ${url}`))
  })
})


describe('S7 · compra:en-curso', () => {
  it('descartar la compra en pantalla la olvida; volver a entrar arranca vacía y nada la recrea', async () => {
    guardarBorrador(CLAVE_COMPRA_EN_CURSO, { compraId: 'c2' })
    jest.spyOn(Alert, 'alert').mockImplementation((_t, _m, b) => { void b?.find((x) => x.text === 'Descartar')?.onPress?.() })
    const { unmount } = pantalla()
    await screen.findByText('Paso 2 de 4', {}, ESPERA)
    expect(puntero()).toBe('c2')
    await userEvent.press(screen.getByRole('button', { name: 'Descartar la compra' }))
    await waitFor(() => expect(descartada).toBe(true), ESPERA)
    expect(await proveedores()).toBeTruthy()
    expect(puntero()).toBeUndefined()
    unmount()
    await pasa(1000)
    pantalla()
    expect(await proveedores()).toBeTruthy()
    expect(puntero()).toBeUndefined()
    expect(mockPost.mock.calls.filter(([u]) => u === '/api/v1/Compras/borradores')).toHaveLength(0)
    expect(mockPut).not.toHaveBeenCalled()
  })

  it('si el descarte falla, sigue siendo la compra en curso', async () => {
    guardarBorrador(CLAVE_COMPRA_EN_CURSO, { compraId: 'c2' })
    mockPost.mockImplementation(() => Promise.reject(new TypeError('Network request failed')))
    jest.spyOn(Alert, 'alert').mockImplementation((_t, _m, b) => { void b?.find((x) => x.text === 'Descartar')?.onPress?.() })
    pantalla()
    await screen.findByText('Paso 2 de 4', {}, ESPERA)
    await userEvent.press(screen.getByRole('button', { name: 'Descartar la compra' }))
    await pasa(100)
    expect(screen.getByText('Paso 2 de 4')).toBeTruthy()
    expect(puntero()).toBe('c2')
  })

  it('el puntero de otro usuario no se toca', async () => {
    useAuthStore.setState({ user: { id: 'u2', roles: ['Comprador'], permissions: [] } as never })
    guardarBorrador(CLAVE_COMPRA_EN_CURSO, { compraId: 'c9' })
    useAuthStore.setState({ user: { id: 'u1', roles: ['Comprador'], permissions: [] } as never })
    guardarBorrador(CLAVE_COMPRA_EN_CURSO, { compraId: 'muerta' })
    pantalla()
    await proveedores()
    expect(puntero()).toBeUndefined()
    useAuthStore.setState({ user: { id: 'u2', roles: ['Comprador'], permissions: [] } as never })
    expect(puntero()).toBe('c9')
  })
})
