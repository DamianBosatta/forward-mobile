import React from 'react'
import { render, screen, waitFor } from '@testing-library/react-native'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { useAuthStore } from '@/features/auth/store/auth.store'
import { storage } from '@/core/utils/storage'
import { leerBorrador } from '@/core/borradores/almacen'
import { useCambiosSinGuardar } from '@/core/hooks/useCambiosSinGuardar'
import { CLAVE_VENTA_EN_CURSO, VentaNuevaPantalla } from '../components/VentaNuevaPantalla'
import { useCarritoVenta } from '../hooks/useCarritoVenta'
import { producto } from '../__testing__/producto'

const mockGet = jest.fn()
const mockPost = jest.fn()
const mockPut = jest.fn()
jest.mock('@/core/api/client', () => ({
  ...jest.requireActual('@/core/api/client'),
  api: { get: (...a: unknown[]) => mockGet(...a), post: (...a: unknown[]) => mockPost(...a), put: (...a: unknown[]) => mockPut(...a) },
}))
const mockDims = jest.fn()
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({ __esModule: true, default: () => mockDims() }))
jest.mock('expo-router', () => ({ useRouter: () => ({ push: jest.fn(), back: jest.fn(), replace: jest.fn() }) }))
jest.mock('expo-secure-store', () => ({ setItemAsync: jest.fn(), getItemAsync: jest.fn() }))
jest.setTimeout(20000)

const pala = producto({ precioVenta: 2600 })
const venta = {
  venta: { id: 'b9', clienteId: 'c7', version: 4, estado: 1, tipoOperacion: 1, porcentajeDescuento: 0, metodoEntrega: 2, metodoEntregaNombre: 'RetiroEnLocal', fechaEntrega: null, cargoFleteAmount: 0, observaciones: '' },
  detalles: [{ id: 'i1', productoId: 'p1', productoNombre: 'Pala', cantidad: 3, precioUnitario: 2600, porcentajeDescuentoItem: 0, stockDisponible: 0 }],
  bultos: [],
}
const socio = { id: 'c7', direccion: 'Tarantino 1898', nombreFantasia: 'Autoservicio Abel', razonSocial: 'Abel SRL' }
const opciones = () => (useCambiosSinGuardar as jest.Mock).mock.calls.at(-1)![1]

const pantalla = (props: React.ComponentProps<typeof VentaNuevaPantalla> = {}) => render(
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><VentaNuevaPantalla {...props} /></QueryClientProvider>,
)
const retomar = () => pantalla({ abrir: { modo: 'retomar', ventaId: 'b9', tipo: 'Presupuesto' } })

beforeEach(() => {
  jest.clearAllMocks()
  storage.clearAll()
  mockDims.mockReturnValue({ width: 390, height: 800, scale: 2, fontScale: 1 })
  useAuthStore.setState({ user: { id: 'u1', roles: ['Vendedor'], permissions: [], maxDescuentoPorcentaje: 10 } as never })
  useCarritoVenta.setState({ lineas: [] })
  mockPut.mockImplementation((_u: string, b: { version: number }) => Promise.resolve({ ventaId: 'b9', version: b.version + 1, message: 'ok' }))
  mockPost.mockImplementation((url: string) => Promise.resolve(url.endsWith('descartar-borrador') ? true : undefined))
  mockGet.mockImplementation((url: string) => {
    if (url === '/api/v1/Ventas/b9') return Promise.resolve(venta)
    if (url === '/api/v1/socios-comerciales/c7') return Promise.resolve(socio)
    if (url.startsWith('/api/v1/Productos/catalogo-stock')) return Promise.resolve({ items: [pala], hasNextPage: false })
    if (url.startsWith('/api/v1/socios-comerciales')) return Promise.resolve({ items: [], hasNextPage: false, page: 1 })
    return Promise.resolve(undefined)
  })
})

describe.each(['light', 'dark'])('venta con borrador (%s) (S1, S2)', () => {
  it('regresión: montar la pantalla no vacía el carrito (otra copia la tiene a medias)', async () => {
    useCarritoVenta.setState({ lineas: [{ productoId: 'p1', producto: pala, cantidad: 2, descuentoPct: 0 }] })
    pantalla()
    await screen.findByText('Nueva venta', {}, { timeout: 5000 }).catch(() => undefined)
    expect(useCarritoVenta.getState().lineas).toHaveLength(1)
  })

  it('al irse suelta el carrito: la próxima venta no arrastra líneas', async () => {
    const p = retomar()
    await screen.findByText('Paso 3 de 4', {}, { timeout: 5000 })
    expect(useCarritoVenta.getState().lineas).toHaveLength(1)
    p.unmount()
    expect(useCarritoVenta.getState().lineas).toHaveLength(0)
  })

  it('sin productos cargados irse no pregunta; con productos sí, con Guardar y Descartar', async () => {
    pantalla()
    expect(opciones().hayDatos).toBe(false)
    const p = retomar()
    await screen.findByText('Paso 3 de 4', {}, { timeout: 5000 })
    await waitFor(() => expect(opciones()).toMatchObject({ hayDatos: true, ruta: '/(tabs)/ventas/nueva' }))
    expect(opciones().borrador).toEqual({ guardar: expect.any(Function), descartar: expect.any(Function), resumen: expect.any(Function), salirSinPreguntar: expect.any(Function) })
    p.unmount()
  })

  it('Guardar deja el puntero y al volver la venta está, con el mismo borrador (sin crear otro)', async () => {
    const primera = retomar()
    await screen.findByText('Paso 3 de 4', {}, { timeout: 5000 })
    await waitFor(() => expect(leerBorrador(CLAVE_VENTA_EN_CURSO)?.valor).toEqual({ ventaId: 'b9', tipo: 'Presupuesto' }))
    await opciones().borrador.guardar()
    primera.unmount()
    expect(useCarritoVenta.getState().lineas).toHaveLength(0)

    pantalla()
    expect(await screen.findByText('Paso 3 de 4', {}, { timeout: 5000 })).toBeTruthy()
    await waitFor(() => expect(useCarritoVenta.getState().lineas).toEqual([{ productoId: 'p1', producto: pala, cantidad: 3, descuentoPct: 0 }]))
    expect(mockPost).not.toHaveBeenCalledWith('/api/v1/Ventas/borradores', expect.anything())
  })

  it('Descartar borra el borrador del servidor, el puntero y el carrito; al volver empieza vacía', async () => {
    const primera = retomar()
    await screen.findByText('Paso 3 de 4', {}, { timeout: 5000 })
    await waitFor(() => expect(leerBorrador(CLAVE_VENTA_EN_CURSO)).toBeTruthy())
    await opciones().borrador.descartar()
    expect(mockPost).toHaveBeenCalledWith('/api/v1/Ventas/b9/descartar-borrador', expect.anything())
    expect(leerBorrador(CLAVE_VENTA_EN_CURSO)).toBeNull()
    expect(useCarritoVenta.getState().lineas).toHaveLength(0)
    primera.unmount()

    pantalla()
    expect(screen.queryByText('Paso 3 de 4')).toBeNull()
  })
})
