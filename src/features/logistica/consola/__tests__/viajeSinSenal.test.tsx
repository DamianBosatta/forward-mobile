import React from 'react'
import { QueryClient, QueryClientProvider, onlineManager } from '@tanstack/react-query'
import { render, screen, userEvent, waitFor } from '@testing-library/react-native'
import { useAuthStore } from '@/features/auth/store/auth.store'
import { useLogisticaStore } from '@/features/logistica/store/logistica.store'
import ConsolaChoferScreen from '../../../../../app/(tabs)/logistica/consola'

/**
 * MR-03 (audit 10): starting a trip without signal must not leave the button loading until the signal comes back (and
 * get lost if the app closes). Rule (plan-mejoras-auditoria-10, MR-03): "para las acciones que importan (iniciar y
 * cerrar viaje, anular, cobros) usar `networkMode: 'always'` y mostrar el error de red en el acto".
 */
jest.mock('expo-camera', () => require('@/features/logistica/__testing__/camara').expoCameraSimulada)
const mockGet = jest.fn()
const mockPost = jest.fn()
jest.mock('@/core/api/client', () => ({
  ...jest.requireActual('@/core/api/client'),
  API_URL: 'http://api.test',
  api: { get: (url: string) => mockGet(url), post: (url: string, body?: unknown) => mockPost(url, body) },
}))
jest.mock('expo-router', () => ({
  useRouter: () => ({ replace: jest.fn(), push: jest.fn() }),
  useLocalSearchParams: () => ({}),
}))
jest.mock('expo-router/react-navigation', () => ({
  useNavigation: () => ({ dispatch: jest.fn() }),
  DrawerActions: { openDrawer: jest.fn() },
  useFocusEffect: (cb: () => void) => { require('react').useEffect(cb, []) },
}))
jest.mock('@/features/logistica/components/PedidoDetalleModal', () => ({ PedidoDetalleModal: () => null }))
jest.mock('@/features/pedidos/lib/sharePdf', () => ({ sharePdf: jest.fn() }))

const HOJA = {
  id: 'h1', choferId: 'u1', choferNombre: 'Carlos Chofer', vehiculoId: 'x', vehiculoPatente: 'AB 123 CD',
  estado: 1, fechaSalida: '2026-10-07T11:00:00Z',
  detalles: [{ id: 'p1', orden: 1, ventaId: 'v', direccion: 'Tarantino 1898', clienteNombre: 'Abel', montoTotal: 50, cantidadBultos: 1, latitud: 0, longitud: 0, estado: 1 }],
}

function pintar() {
  useAuthStore.setState({
    user: { id: 'u1', username: 'c', nombre: 'Carlos', apellido: 'Chofer', roles: [], permissions: [{ module: 'MOD_VIAJES', canRead: true }] },
  } as never)
  mockGet.mockImplementation((url: string) =>
    url.endsWith('/hojas-ruta/h1') ? Promise.resolve(HOJA)
      : url.includes('hojas-ruta?') ? Promise.resolve([{ id: 'h1' }])
      : Promise.reject(new Error(`sin respuesta: ${url}`)),
  )
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  render(<QueryClientProvider client={qc}><ConsolaChoferScreen /></QueryClientProvider>)
  return qc
}

beforeEach(() => {
  jest.clearAllMocks()
  useLogisticaStore.getState().reset()
})
afterEach(() => onlineManager.setOnline(true))

describe('iniciar el recorrido sin señal (MR-03)', () => {
  it('sale en el acto: el error de red se muestra enseguida y no queda nada en pausa', async () => {
    const qc = pintar()
    const boton = await screen.findByLabelText('Iniciar recorrido')
    onlineManager.setOnline(false)
    mockPost.mockRejectedValue(new TypeError('Network request failed'))

    await userEvent.press(boton)

    expect(await screen.findByText('Sin conexión. Revisá tu red e intentá de nuevo.')).toBeTruthy()
    expect(mockPost).toHaveBeenCalledWith('/api/v1/Logistica/hojas-ruta/h1/iniciar', undefined)
    expect(qc.getMutationCache().getAll().filter((m) => m.state.isPaused)).toHaveLength(0)
    // The trip did not start: the button is still there to try again.
    expect(screen.getByLabelText('Iniciar recorrido')).toBeTruthy()
  })

  it('con señal sigue igual que antes: inicia el recorrido', async () => {
    pintar()
    mockPost.mockResolvedValue('h1')
    await userEvent.press(await screen.findByLabelText('Iniciar recorrido'))
    await waitFor(() => expect(mockPost).toHaveBeenCalledWith('/api/v1/Logistica/hojas-ruta/h1/iniciar', undefined))
    expect(screen.queryByText(/Sin conexión/)).toBeNull()
  })
})
