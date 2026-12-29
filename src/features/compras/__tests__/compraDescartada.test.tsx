/** Una compra a medias que ya se descartó no se retoma (S7). Que descartar olvida el puntero está en `compraNueva.aviso` y `ui/compraBorrador`. */
import React from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, userEvent, waitFor } from '@testing-library/react-native'
import { ApiError } from '@/core/api/client'
import { useAuthStore } from '@/core/auth/store/auth.store'
import { DEPOSITO_CENTRAL_ID } from '@/core/constants/depositos'
import { guardarBorrador, leerBorrador } from '@/core/borradores/almacen'
import { storage } from '@/core/utils/storage'
import { CompraNueva, CLAVE_COMPRA_EN_CURSO } from '../components/CompraNueva'

const mockGet = jest.fn()
const mockPost = jest.fn()
jest.mock('@/core/realtime/stockEnVivo')
jest.mock('@/core/api/client', () => ({
  ...jest.requireActual('@/core/api/client'),
  api: { get: (...a: unknown[]) => mockGet(...a), post: (...a: unknown[]) => mockPost(...a), put: jest.fn(), postConSobre: jest.fn() },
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

beforeEach(() => {
  storage.clearAll()
  useAuthStore.setState({ user: { id: 'u1', roles: ['Comprador'], permissions: [] } as never })
  mockPost.mockReset().mockImplementation((url: string) => Promise.resolve(url === '/api/v1/Compras/borradores' ? { compraId: 'c2', version: 10, message: 'ok' } : true))
  mockGet.mockReset().mockImplementation((url: string) => {
    // Así contesta el servidor un borrador de compra descartado: no lo devuelve.
    if (url === '/api/v1/Compras/muerta') return Promise.reject(new ApiError(404, INACTIVA))
    if (url === '/api/v1/Compras/c2') return Promise.resolve(compra('c2'))
    if (url.startsWith('/api/v1/socios-comerciales?')) return Promise.resolve({ items: [{ id: 'p1', razonSocial: 'Insumos del Sur SA', requiereCompletar: false }], totalCount: 1 })
    if (url.startsWith('/api/v1/socios-comerciales/')) return Promise.resolve({ id: 'p1', razonSocial: 'Insumos del Sur SA', condicionesDeCompraFaltantes: [] })
    if (url.startsWith('/api/v1/Productos/catalogo-stock?')) return Promise.resolve({ items: [], page: 1, totalCount: 0, hasNextPage: false })
    if (url === '/api/v1/Depositos') return Promise.resolve([{ id: DEPOSITO_CENTRAL_ID, nombre: 'Depósito Central' }])
    return Promise.reject(new Error(`GET inesperado ${url}`))
  })
})

describe('una compra a medias que ya se descartó (S7)', () => {
  it('no se retoma: olvida el puntero y arranca una compra nueva que sirve', async () => {
    guardarBorrador(CLAVE_COMPRA_EN_CURSO, { compraId: 'muerta' })
    pantalla()
    const proveedor = await proveedores()
    expect(puntero()).toBeUndefined()
    await userEvent.press(proveedor)
    await waitFor(() => expect(screen.getByRole('button', { name: 'Continuar a productos' })).toBeEnabled(), ESPERA)
    await userEvent.press(screen.getByRole('button', { name: 'Continuar a productos' }))
    expect(await screen.findByText('Paso 2 de 4', {}, ESPERA)).toBeTruthy()
    expect(puntero()).toBe('c2')
  })

  it('abierta desde una lista vieja, no queda como la compra en curso', async () => {
    pantalla({ borradorId: 'muerta' })
    expect(await screen.findByText(INACTIVA, {}, ESPERA)).toBeTruthy()
    await waitFor(() => expect(puntero()).toBeUndefined())
  })

  it('un borrador de compra que sigue vivo se retoma como siempre', async () => {
    guardarBorrador(CLAVE_COMPRA_EN_CURSO, { compraId: 'c2' })
    pantalla()
    expect(await screen.findByText('Paso 2 de 4', {}, ESPERA)).toBeTruthy()
    expect(puntero()).toBe('c2')
  })
})
