import React from 'react'
import { act, render, screen, userEvent, waitFor } from '@testing-library/react-native'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { CompraNueva, CLAVE_COMPRA_EN_CURSO, RUTA_COMPRA_NUEVA } from '../../components/CompraNueva'
import { DEPOSITO_CENTRAL_ID } from '@/core/constants/depositos'
import { useAuthStore } from '@/features/auth/store/auth.store'
import { storage } from '@/core/utils/storage'
import { leerBorrador } from '@/core/borradores/almacen'
import { useCambiosSinGuardar } from '@/core/hooks/useCambiosSinGuardar'

const mockGet = jest.fn()
const mockPost = jest.fn()
const mockPut = jest.fn()
jest.mock('@/core/realtime/stockEnVivo', () => require('@/features/compras/__testing__/mockGestorStock').mockStockEnVivo())
jest.mock('@/core/api/client', () => ({
  api: { get: (...a: unknown[]) => mockGet(...a), post: (...a: unknown[]) => mockPost(...a), put: (...a: unknown[]) => mockPut(...a), postConSobre: jest.fn() },
  API_URL: 'x',
}))
jest.mock('expo-router', () => ({ useRouter: () => ({ push: jest.fn(), replace: jest.fn(), back: jest.fn() }) }))
jest.mock('@/core/auth/RequirePermission', () => ({ usePermissions: () => ({ canDo: () => true }) }))
jest.mock('@/core/utils/useNetworkStatus', () => ({ useNetworkStatus: () => ({ isConnected: true }) }))
jest.setTimeout(20000)

const ESPERA = { timeout: 3000 }
const COMPLETO = { id: 'p1', razonSocial: 'Insumos del Sur SA', requiereCompletar: false }
const opciones = () => (useCambiosSinGuardar as jest.Mock).mock.calls.at(-1)![1]
const pantalla = () => render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><CompraNueva /></QueryClientProvider>)
const posts = (fin: string) => mockPost.mock.calls.filter(([u]) => String(u).endsWith(fin))

beforeEach(() => {
  jest.clearAllMocks()
  storage.clearAll()
  useAuthStore.setState({ user: { id: 'u1', roles: ['Comprador'], permissions: [] } as never })
  mockGet.mockImplementation((url: string) => {
    if (url.startsWith('/api/v1/socios-comerciales?')) return Promise.resolve({ items: [COMPLETO], totalCount: 1 })
    if (url.startsWith('/api/v1/socios-comerciales/')) return Promise.resolve({ id: 'p1', razonSocial: 'Insumos del Sur SA', condicionesDeCompraFaltantes: [] })
    if (url.startsWith('/api/v1/Productos/catalogo-stock?')) return Promise.resolve({ items: [{ id: 'pr1', nombre: 'Balde Nuvia 10L' }], page: 1, totalCount: 1, hasNextPage: false })
    if (url === '/api/v1/Productos/pr1') return Promise.resolve({ id: 'pr1', precioCompraBase: 1020 })
    if (url === '/api/v1/Depositos') return Promise.resolve([{ id: DEPOSITO_CENTRAL_ID, nombre: 'Depósito Central' }])
    if (url === '/api/v1/Compras/c1') {
      return Promise.resolve({
        id: 'c1', version: 11, proveedorId: 'p1', depositoId: DEPOSITO_CENTRAL_ID, gastosOperativos: 0, subtotalBrutoAmount: 0, descuentoTotalAmount: 0,
        detalles: [{ productoId: 'pr1', nombreProducto: 'Balde Nuvia 10L', cantidad: 48, cantidadIngresada: 4, unidadCompra: 'Bulto', costoUnitarioBaseAmount: 0 }],
      })
    }
    return Promise.reject(new Error(`GET inesperado ${url}`))
  })
  mockPost.mockImplementation((url: string) => Promise.resolve(url === '/api/v1/Compras/borradores' ? { compraId: 'c1', version: 10, message: 'ok' } : true))
  let v = 10
  mockPut.mockImplementation(() => Promise.resolve({ compraId: 'c1', version: ++v, message: 'ok' }))
})

async function conCompraCargada() {
  const r = pantalla()
  await userEvent.press(await screen.findByRole('radio', { name: 'Insumos del Sur SA' }, ESPERA))
  await waitFor(() => expect(screen.getByRole('button', { name: 'Continuar a productos' })).toBeEnabled(), ESPERA)
  await userEvent.press(screen.getByRole('button', { name: 'Continuar a productos' }))
  await screen.findByText('Paso 2 de 4', {}, ESPERA)
  await userEvent.press(await screen.findByRole('button', { name: 'Agregar Balde Nuvia 10L' }, ESPERA))
  await screen.findByText(/por unidad/, {}, ESPERA)
  return r
}

describe.each(['light', 'dark'])('compra con borrador (%s) (S1, S2)', () => {
  it('sin datos cargados sale sin el diálogo', async () => {
    pantalla()
    await screen.findByRole('radio', { name: 'Insumos del Sur SA' }, ESPERA)
    expect(opciones()).toMatchObject({ hayDatos: false, ruta: RUTA_COMPRA_NUEVA })
  })

  it('con productos cargados pregunta al salir', async () => {
    await conCompraCargada()
    expect(opciones()).toMatchObject({ hayDatos: true, ruta: RUTA_COMPRA_NUEVA })
    expect(opciones().borrador).toEqual({ guardar: expect.any(Function), descartar: expect.any(Function), resumen: expect.any(Function) })
  })

  it('Guardar deja el borrador y al volver la compra está', async () => {
    const primera = await conCompraCargada()
    await act(async () => { await opciones().borrador.guardar() })
    expect(mockPut).toHaveBeenCalled()
    expect(leerBorrador(CLAVE_COMPRA_EN_CURSO)?.valor).toEqual({ compraId: 'c1' })
    primera.unmount()
    mockPost.mockClear()

    pantalla()
    expect(await screen.findByText('Paso 2 de 4', {}, ESPERA)).toBeTruthy()
    await waitFor(() => expect(mockGet).toHaveBeenCalledWith('/api/v1/Compras/c1'), ESPERA)
    expect(posts('/Compras/borradores')).toHaveLength(0)
    await waitFor(() => expect(opciones().hayDatos).toBe(true), ESPERA)
  })

  it('Descartar borra el borrador y al volver empieza vacía', async () => {
    const primera = await conCompraCargada()
    await act(async () => { await opciones().borrador.descartar() })
    expect(posts('/Compras/c1/descartar-borrador')).toHaveLength(1)
    expect(leerBorrador(CLAVE_COMPRA_EN_CURSO)).toBeNull()
    primera.unmount()

    pantalla()
    await screen.findByRole('radio', { name: 'Insumos del Sur SA' }, ESPERA)
    expect(mockGet).not.toHaveBeenCalledWith('/api/v1/Compras/c1')
    expect(opciones().hayDatos).toBe(false)
  })
})
