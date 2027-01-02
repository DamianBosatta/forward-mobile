import React from 'react'
import { QueryClientProvider, onlineManager } from '@tanstack/react-query'
import { act, render, screen } from '@testing-library/react-native'
import { ApiError } from '@/core/api/client'
import { useAuthStore } from '@/core/auth/store/auth.store'
import { crearQueryClient } from '@/core/query/queryClient'
import type { VentaPreparacion } from '@/libs/api-client/logistica'
import { HojasDeRutaScreen } from '../components/HojasDeRutaScreen'
import { PedidoDetalleModal } from '../components/PedidoDetalleModal'
import { PedidoPorPrepararDetalle } from '../porPreparar/PedidoPorPrepararDetalle'

const mockGet = jest.fn()
jest.mock('@/core/api/client', () => ({
  ...jest.requireActual('@/core/api/client'),
  API_URL: 'http://api.test',
  api: { get: (url: string) => mockGet(url) },
}))
jest.mock('expo-router', () => ({ useRouter: () => ({ push: jest.fn(), back: jest.fn() }), useNavigation: () => ({ dispatch: jest.fn() }) }))
jest.mock('@/core/ui/fw/useMenuLeading', () => ({ useMenuLeading: () => undefined }))

// El texto aprobado del dibujo "sin conexión" (`textoSinConexion`).
const SIN_CONEXION = /^Parece que no hay señal/
const pintar = (ui: React.ReactElement) => render(<QueryClientProvider client={crearQueryClient({ retry: false })}>{ui}</QueryClientProvider>)
const PEDIDO = { id: 'v1', codigoPedido: 'A1', clienteNombre: 'C', vendedorNombre: 'V', direccion: 'D', estado: 2, metodoEntrega: 1, itemsCount: 1 } as unknown as VentaPreparacion

/** Sin red y sin nada guardado, React Query deja la consulta en pausa: sin datos, sin carga y sin error. */
describe('logística sin red y sin nada guardado: dice que falta la señal (S11)', () => {
  beforeEach(() => {
    mockGet.mockReset()
    useAuthStore.setState({ user: { id: 'u1', username: 'x', roles: [], permissions: [{ module: 'MOD_VENTAS', canRead: true }] } } as never)
    onlineManager.setOnline(false)
  })
  afterEach(() => { act(() => { onlineManager.setOnline(true) }) })

  it('hojas de ruta: no dice que no hay ninguna', () => {
    pintar(<HojasDeRutaScreen />)
    expect(screen.getByText(SIN_CONEXION)).toBeTruthy()
    expect(screen.queryByText('No hay hojas de ruta en curso.')).toBeNull()
  })

  it('contenido del pedido: no dice que el pedido no tiene items', () => {
    pintar(<PedidoDetalleModal ventaId="v1" clienteNombre="C" isVisible onClose={jest.fn()} />)
    expect(screen.getByText(/^Sin conexión/)).toBeTruthy()
    expect(screen.queryByText('El pedido no tiene items')).toBeNull()
  })

  it('pedido por preparar: no deja la lista de productos en blanco', () => {
    pintar(<PedidoPorPrepararDetalle pedido={PEDIDO} />)
    expect(screen.getByText(SIN_CONEXION)).toBeTruthy()
  })
})

describe('logística con red: la falla del servidor no se culpa a la conexión (S11)', () => {
  it('hojas de ruta con un 500', async () => {
    mockGet.mockRejectedValue(new ApiError(500, 'Error interno'))
    pintar(<HojasDeRutaScreen />)
    expect(await screen.findByText('No se pudieron cargar las hojas de ruta.')).toBeTruthy()
    expect(screen.queryByText(SIN_CONEXION)).toBeNull()
    expect(screen.getByText(/de nuestro lado/)).toBeTruthy()
  })
})
