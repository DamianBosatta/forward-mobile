/** Los avisos de «Descartar borrador» salen en la ventana de la app (inventario, filas 18 y 19). */
import React from 'react'
import { Alert } from 'react-native'
import { act, fireEvent, render, screen } from '@testing-library/react-native'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { AnfitrionDeAvisos, atrasDeAndroid, botonesDelAviso, enPlataforma, pasarPausa, tocarBoton, ventana } from '@/core/avisos/testing/avisosEnPrueba'
import { ApiError } from '@/core/api/client'
import { useAuthStore } from '@/core/auth/store/auth.store'
import { storage } from '@/core/utils/storage'
import { VentaNuevaPantalla } from '../components/VentaNuevaPantalla'
import { useCarritoVenta } from '../hooks/useCarritoVenta'
import { producto } from '../__testing__/producto'

const mockBack = jest.fn()
jest.mock('expo-router', () => ({
  router: { back: () => mockBack() },
  useRouter: () => ({ push: jest.fn(), back: () => mockBack(), replace: jest.fn() }),
}))
jest.mock('expo-secure-store', () => ({ setItemAsync: jest.fn(), getItemAsync: jest.fn() }))
jest.mock('@/core/realtime/stockEnVivo', () => ({
  ...jest.requireActual('@/core/realtime/stockEnVivo'),
  gestorStock: { suscribir: () => () => {}, reintentar: jest.fn(), enVivo: () => false },
}))
const mockGet = jest.fn()
const mockPost = jest.fn()
jest.mock('@/core/api/client', () => ({
  ...jest.requireActual('@/core/api/client'),
  api: { get: (...a: unknown[]) => mockGet(...a), post: (...a: unknown[]) => mockPost(...a), put: jest.fn(async () => ({ ventaId: 'b9', version: 5 })) },
}))
jest.setTimeout(20_000)

const TITULO = '¿Descartar el borrador?'
const MENSAJE = 'Se borra lo cargado en esta venta.'
const FALLA = ['No se pudo descartar el borrador', 'Probá de nuevo; si no, se descarta solo a las 48 h sin cambios.'] as const
const venta = {
  venta: { id: 'b9', clienteId: 'c7', version: 4, estado: 1, tipoOperacion: 1, porcentajeDescuento: 0, metodoEntrega: 2, metodoEntregaNombre: 'RetiroEnLocal', fechaEntrega: null, cargoFleteAmount: 0, observaciones: '' },
  detalles: [{ id: 'i1', productoId: 'p1', productoNombre: 'Pala vieja', cantidad: 3, precioUnitario: 2496, porcentajeDescuentoItem: 0, stockDisponible: 0 }],
  bultos: [],
}

const asentar = () => act(async () => { await jest.advanceTimersByTimeAsync(10) })
const descartes = () => mockPost.mock.calls.filter((c) => c[0] === '/api/v1/Ventas/b9/descartar-borrador').length

/** Un borrador retomado: abre en el carrito, con el tacho en la barra de arriba. */
async function pedirDescartar() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })
  render(
    <AnfitrionDeAvisos>
      <QueryClientProvider client={qc}><VentaNuevaPantalla abrir={{ modo: 'retomar', ventaId: 'b9', tipo: 'Presupuesto' }} /></QueryClientProvider>
    </AnfitrionDeAvisos>,
  )
  fireEvent.press(await screen.findByRole('button', { name: 'Descartar borrador' }))
  await asentar()
}

beforeEach(() => {
  jest.useFakeTimers()
  jest.spyOn(Alert, 'alert').mockImplementation(() => {})
  mockBack.mockClear()
  storage.clearAll()
  useCarritoVenta.setState({ lineas: [] })
  useAuthStore.setState({ user: { id: 'u', username: 'u', roles: ['Vendedor'], permissions: [], maxDescuentoPorcentaje: 10 } as never })
  mockPost.mockReset().mockResolvedValue(true)
  mockGet.mockReset().mockImplementation((url: string) => {
    if (url === '/api/v1/Ventas/b9') return Promise.resolve(venta)
    if (url === '/api/v1/socios-comerciales/c7') return Promise.resolve({ id: 'c7', direccion: 'Tarantino 1898' })
    if (url.startsWith('/api/v1/Productos/catalogo-stock')) return Promise.resolve({ items: [producto()], hasNextPage: false })
    // Tras descartar, la pantalla vuelve al paso 1 y lista clientes.
    return Promise.resolve(url.includes('feriados') ? [] : { items: [], hasNextPage: false })
  })
})
afterEach(() => {
  jest.useRealTimers()
  jest.restoreAllMocks()
})

describe('descartar el borrador de la venta en Android', () => {
  enPlataforma('android')

  it('fila 18: pregunta en la ventana; atrás no la cierra y «Cancelar» no descarta', async () => {
    await pedirDescartar()
    expect(ventana().getByText(TITULO)).toBeTruthy()
    expect(ventana().getByText(MENSAJE)).toBeTruthy()
    expect(botonesDelAviso()).toEqual(['Descartar', 'Cancelar'])
    expect(Alert.alert).not.toHaveBeenCalled()
    atrasDeAndroid()
    pasarPausa()
    expect(botonesDelAviso()).toEqual(['Descartar', 'Cancelar'])
    tocarBoton('Cancelar')
    await asentar()
    pasarPausa()
    expect(botonesDelAviso()).toEqual([])
    expect(descartes()).toBe(0)
    expect(mockBack).not.toHaveBeenCalled()
  })

  it('fila 18: «Descartar» descarta una vez y vuelve una vez', async () => {
    await pedirDescartar()
    tocarBoton('Descartar')
    await asentar()
    pasarPausa()
    expect(descartes()).toBe(1)
    expect(mockBack).toHaveBeenCalledTimes(1)
    expect(botonesDelAviso()).toEqual([])
  })

  it('fila 19: si el servidor no descarta, lo dice después de la pausa y no vuelve', async () => {
    mockPost.mockRejectedValue(new ApiError(500, 'error'))
    await pedirDescartar()
    tocarBoton('Descartar')
    await asentar()
    expect(botonesDelAviso()).toEqual([])
    pasarPausa()
    expect(ventana().getByText(FALLA[0])).toBeTruthy()
    expect(ventana().getByText(FALLA[1])).toBeTruthy()
    expect(botonesDelAviso()).toEqual(['OK'])
    expect(Alert.alert).not.toHaveBeenCalled()
    const antes = descartes()
    atrasDeAndroid()
    pasarPausa()
    expect(botonesDelAviso()).toEqual(['OK'])
    tocarBoton('OK')
    pasarPausa()
    expect(botonesDelAviso()).toEqual([])
    expect(descartes()).toBe(antes)
    expect(mockBack).not.toHaveBeenCalled()
  })
})

describe('descartar el borrador de la venta en iPhone', () => {
  enPlataforma('ios')

  it('filas 18 y 19: los dos avisos son los del sistema, con los mismos argumentos', async () => {
    mockPost.mockRejectedValue(new ApiError(500, 'error'))
    await pedirDescartar()
    const nativo = (Alert.alert as jest.Mock).mock.calls
    expect(nativo).toEqual([[TITULO, MENSAJE, [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Descartar', style: 'destructive', onPress: expect.any(Function) },
    ]]])
    act(() => { void nativo[0][2][1].onPress() })
    await asentar()
    expect(nativo[1]).toEqual([...FALLA])
    expect(botonesDelAviso()).toEqual([])
  })
})
