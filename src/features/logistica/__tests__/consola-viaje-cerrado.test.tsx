import React from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, fireEvent, render, screen } from '@testing-library/react-native'
import { useAuthStore } from '@/features/auth/store/auth.store'
import { useLogisticaStore } from '@/features/logistica/store/logistica.store'
import { useHojaRutaGuardada } from '@/features/logistica/store/hojaRutaGuardada.store'
import { storage } from '@/core/utils/storage'
import ConsolaChoferScreen from '../../../../app/(tabs)/logistica/consola'

const mockGet = jest.fn()
const mockPost = jest.fn()
jest.mock('@/core/api/client', () => ({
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
jest.mock('expo-location', () => ({ Accuracy: { Balanced: 3 }, getForegroundPermissionsAsync: jest.fn().mockResolvedValue({ granted: true }), requestForegroundPermissionsAsync: jest.fn(), startLocationUpdatesAsync: jest.fn(), stopLocationUpdatesAsync: jest.fn(), hasStartedLocationUpdatesAsync: jest.fn().mockResolvedValue(false) }))
jest.mock('expo-task-manager', () => ({ defineTask: jest.fn() }))

const EN_CURSO = 2
const FINALIZADA = 3
const viaje = (id: string, estado: number, calle: string) => ({
  id, choferId: 'u1', choferNombre: 'Carlos Chofer', vehiculoId: 'x', vehiculoPatente: 'AB 123 CD', estado, fechaSalida: '2026-10-07T11:00:00Z',
  detalles: [{ id: `p-${id}`, ventaId: `v-${id}`, orden: 1, estado: estado === FINALIZADA ? 3 : 1, direccion: calle, clienteNombre: `Cliente ${id}` }],
  paradasCobro: [],
})

/** El servidor de la prueba: los viajes de hoy, y los que están en curso cuando se pide por estado. */
let viajes: ReturnType<typeof viaje>[] = []
const servir = () => mockGet.mockImplementation((url: string) => {
  const detalle = viajes.find((v) => url.endsWith(`/hojas-ruta/${v.id}`))
  if (detalle) return Promise.resolve(detalle)
  if (url.includes('hojas-ruta?')) return Promise.resolve(/estado=/i.test(url) ? viajes.filter((v) => v.estado === EN_CURSO) : viajes)
  return Promise.reject(new Error(`sin respuesta: ${url}`))
})
const cliente = () => new QueryClient({ defaultOptions: { queries: { retry: false } } })
const pintar = (qc = cliente()) => render(<QueryClientProvider client={qc}><ConsolaChoferScreen /></QueryClientProvider>)

beforeEach(() => {
  jest.clearAllMocks()
  storage.clearAll()
  useLogisticaStore.getState().reset()
  useAuthStore.setState({
    isAuthenticated: true,
    user: { id: 'u1', username: 'c', nombre: 'Carlos', apellido: 'Chofer', roles: [], permissions: [{ module: 'MOD_VIAJES', canRead: true }] },
  } as never)
})

describe('Un viaje cerrado no tapa al siguiente', () => {
  it('después de cerrar, si otro viaje está en curso, la consola pasa a ese', async () => {
    viajes = [viaje('h1', EN_CURSO, 'Calle Uno 1')]
    viajes[0].detalles[0].estado = 3
    servir()
    mockPost.mockImplementation(() => { viajes = [viaje('h1', FINALIZADA, 'Calle Uno 1')]; return Promise.resolve(null) })
    const qc = cliente()
    pintar(qc)
    fireEvent.press(await screen.findByLabelText('Cerrar viaje'))
    const confirmar = await screen.findAllByLabelText(/^Cerrar viaje$|^Cerrar$/)
    fireEvent.press(confirmar[confirmar.length - 1])
    expect(await screen.findByText('Viaje finalizado.')).toBeTruthy()

    viajes = [viaje('h1', FINALIZADA, 'Calle Uno 1'), viaje('h2', EN_CURSO, 'Calle Dos 2')]
    await act(async () => { await qc.invalidateQueries() })
    expect(await screen.findByText('Calle Dos 2')).toBeTruthy()
    expect(screen.queryByText('Viaje finalizado.')).toBeNull()
  })

  it('al abrir la app con un viaje cerrado guardado y su detalle en caché, muestra el que está en curso', async () => {
    const cerrado = viaje('h1', FINALIZADA, 'Calle Uno 1')
    viajes = [cerrado]
    servir()
    const qc = cliente()
    const primera = pintar(qc)
    expect(await screen.findByText('Viaje finalizado.')).toBeTruthy()
    primera.unmount()
    useHojaRutaGuardada.getState().guardar(cerrado as never)
    useLogisticaStore.getState().setActiveTripId('h1')

    viajes = [cerrado, viaje('h2', EN_CURSO, 'Calle Dos 2')]
    // Pasó el tiempo con la app cerrada: lo guardado se muestra, pero ya venció.
    await qc.invalidateQueries({ refetchType: 'none' })
    pintar(qc)
    expect(await screen.findByText('Calle Dos 2')).toBeTruthy()
    expect(screen.queryByText('Viaje finalizado.')).toBeNull()
  })
})
