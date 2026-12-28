/** Descartar la compra, y su falla, salen en la ventana de la app (inventario, filas 5 y 6). */
import React from 'react'
import { Alert } from 'react-native'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, fireEvent, render, screen } from '@testing-library/react-native'
import { AnfitrionDeAvisos, atrasDeAndroid, botonesDelAviso, enPlataforma, pasarPausa, tocarBoton, ventana } from '@/core/avisos/testing/avisosEnPrueba'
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
const mockBack = jest.fn()
jest.mock('expo-router', () => ({ useRouter: () => ({ push: jest.fn(), replace: jest.fn(), back: mockBack }) }))
jest.mock('@/core/auth/RequirePermission', () => ({ usePermissions: () => ({ canDo: () => true }) }))
jest.mock('@/core/utils/useNetworkStatus', () => ({ useNetworkStatus: () => ({ isConnected: true }) }))

const TITULO = 'Descartar la compra'
const MENSAJE = 'Se borra este borrador. No se puede deshacer.'
const FALLA = 'La compra ya fue confirmada.'
const BOTONES = ['Descartar', 'Volver']
const asentar = () => act(async () => { for (let i = 0; i < 10; i++) await Promise.resolve() })
const descartes = () => mockPost.mock.calls.filter(([u]) => String(u).endsWith('/Compras/c1/descartar-borrador'))

/** Retoma la compra a medias y toca el tacho de la barra. */
async function pedirDescarte() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity }, mutations: { gcTime: Infinity } } })
  render(<AnfitrionDeAvisos><QueryClientProvider client={qc}><CompraNueva /></QueryClientProvider></AnfitrionDeAvisos>)
  await screen.findByText('Paso 2 de 4')
  fireEvent.press(screen.getByRole('button', { name: TITULO }))
}

beforeEach(() => {
  jest.useFakeTimers()
  jest.spyOn(Alert, 'alert').mockImplementation(() => {})
  storage.clearAll()
  useAuthStore.setState({ user: { id: 'u1', roles: ['Comprador'], permissions: [] } as never })
  guardarBorrador(CLAVE_COMPRA_EN_CURSO, { compraId: 'c1' })
  mockBack.mockReset()
  mockPost.mockReset().mockResolvedValue(true)
  mockGet.mockReset().mockImplementation((url: string) => {
    if (url === '/api/v1/Compras/c1') {
      return Promise.resolve({ id: 'c1', version: 11, proveedorId: 'p1', depositoId: DEPOSITO_CENTRAL_ID, gastosOperativos: 0, subtotalBrutoAmount: 0, descuentoTotalAmount: 0, detalles: [] })
    }
    if (url.startsWith('/api/v1/socios-comerciales/')) return Promise.resolve({ id: 'p1', razonSocial: 'Insumos del Sur SA', condicionesDeCompraFaltantes: [] })
    if (url.startsWith('/api/v1/socios-comerciales?')) return Promise.resolve({ items: [], totalCount: 0 })
    if (url.startsWith('/api/v1/Productos/catalogo-stock?')) return Promise.resolve({ items: [], page: 1, totalCount: 0, hasNextPage: false })
    if (url === '/api/v1/Depositos') return Promise.resolve([{ id: DEPOSITO_CENTRAL_ID, nombre: 'Depósito Central' }])
    return Promise.reject(new Error(`GET inesperado ${url}`))
  })
})
afterEach(() => {
  jest.useRealTimers()
  jest.restoreAllMocks()
})

describe('descartar la compra en Android', () => {
  enPlataforma('android')

  it('confirma en la ventana de la app y el atrás no la cierra', async () => {
    await pedirDescarte()
    expect(ventana().getByText(TITULO)).toBeTruthy()
    expect(ventana().getByText(MENSAJE)).toBeTruthy()
    expect(botonesDelAviso()).toEqual(BOTONES)
    expect(Alert.alert).not.toHaveBeenCalled()
    atrasDeAndroid()
    await asentar()
    pasarPausa()
    expect(botonesDelAviso()).toEqual(BOTONES)
    expect(descartes()).toHaveLength(0)
  })

  it('«Volver» no descarta ni sale', async () => {
    await pedirDescarte()
    tocarBoton('Volver')
    await asentar()
    pasarPausa()
    expect(descartes()).toHaveLength(0)
    expect(mockBack).not.toHaveBeenCalled()
    expect(leerBorrador(CLAVE_COMPRA_EN_CURSO)).toBeTruthy()
    expect(botonesDelAviso()).toEqual([])
  })

  it('«Descartar» borra el borrador una vez, olvida la compra a medias y sale', async () => {
    await pedirDescarte()
    tocarBoton('Descartar')
    await asentar()
    pasarPausa()
    expect(descartes()).toHaveLength(1)
    expect(mockBack).toHaveBeenCalledTimes(1)
    // Lo cargado en memoria se tira: la pantalla se remonta y vuelve a pedir proveedor.
    expect(screen.queryByText('Paso 2 de 4')).toBeNull()
    expect(screen.getByText('Paso 1 de 4')).toBeTruthy()
    expect(leerBorrador(CLAVE_COMPRA_EN_CURSO)).toBeNull()
    expect(botonesDelAviso()).toEqual([])
  })

  it('si el servidor no la descarta, después de la pausa avisa «No se descartó» y no sale', async () => {
    mockPost.mockRejectedValue(new ApiError(409, FALLA))
    await pedirDescarte()
    tocarBoton('Descartar')
    await asentar()
    expect(botonesDelAviso()).toEqual([])
    pasarPausa()
    expect(ventana().getByText('No se descartó')).toBeTruthy()
    expect(ventana().getByText(FALLA)).toBeTruthy()
    expect(botonesDelAviso()).toEqual(['OK'])
    expect(Alert.alert).not.toHaveBeenCalled()
    atrasDeAndroid()
    pasarPausa()
    expect(botonesDelAviso()).toEqual(['OK'])
    tocarBoton('OK')
    pasarPausa()
    expect(botonesDelAviso()).toEqual([])
    expect(descartes()).toHaveLength(1)
    expect(mockBack).not.toHaveBeenCalled()
    expect(leerBorrador(CLAVE_COMPRA_EN_CURSO)).toBeTruthy()
  })
})

describe('descartar la compra en iPhone', () => {
  enPlataforma('ios')

  it('usa el aviso nativo con los mismos argumentos, y también para «No se descartó»', async () => {
    mockPost.mockRejectedValue(new ApiError(409, FALLA))
    await pedirDescarte()
    const nativo = (Alert.alert as jest.Mock).mock.calls
    expect(nativo).toEqual([[TITULO, MENSAJE, [
      { text: 'Volver', style: 'cancel' },
      { text: 'Descartar', style: 'destructive', onPress: expect.any(Function) },
    ]]])
    await act(async () => { nativo[0][2][1].onPress() })
    await asentar()
    expect(nativo.slice(1)).toEqual([['No se descartó', FALLA]])
    expect(botonesDelAviso()).toEqual([])
  })
})
