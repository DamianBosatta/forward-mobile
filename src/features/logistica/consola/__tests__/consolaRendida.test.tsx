import React from 'react'
import { StyleSheet } from 'react-native'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor } from '@testing-library/react-native'
import { useAuthStore } from '@/features/auth/store/auth.store'
import { useLogisticaStore } from '@/features/logistica/store/logistica.store'
import { useHojaRutaGuardada } from '@/features/logistica/store/hojaRutaGuardada.store'
import { maxFontScale, themeColors } from '@/libs/theme'
import { TEMAS, conTema } from '@/core/ui/fw/__testing__/tema'
import ConsolaChoferScreen from '../../../../../app/(tabs)/logistica/consola'

/**
 * MF-02 (audit 10): a trip the office already settled (`Rendida`) is as closed as a `Finalizada` one for the driver:
 * the closed notice and the "Cambiar de ruta" footer show, nothing offers to report or close it, and a saved Rendida
 * trip does not hijack the console.
 * MV-12: the "A cobrar hoy" row of the teal card shrinks its label and keeps the amount on one line.
 */
const mockGet = jest.fn()
jest.mock('@/core/api/client', () => ({
  ...jest.requireActual('@/core/api/client'),
  API_URL: 'http://api.test',
  api: { get: (url: string) => mockGet(url), post: jest.fn() },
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

const ESTADO = { Finalizada: 3, Rendida: 6 } as const

const parada = (o: { id: string } & Record<string, unknown>) => ({
  ventaId: 'v', telefono: '11 4567-8900', cantidadBultos: 2, latitud: 0, longitud: 0, estado: 2, ...o,
})
const hoja = (estado: number, extra: Record<string, unknown> = {}) => ({
  id: 'h1', choferId: 'u1', choferNombre: 'Carlos Chofer', vehiculoId: 'x', vehiculoPatente: 'AB 123 CD',
  estado, fechaSalida: '2026-10-07T11:00:00Z',
  detalles: [parada({ id: 'p1', orden: 1, direccion: 'Tarantino 1898', clienteNombre: 'Autoservicio Abel', montoTotal: 50 })],
  ...extra,
})

function pintar(h: unknown) {
  useAuthStore.setState({
    user: { id: 'u1', username: 'c', nombre: 'Carlos', apellido: 'Chofer', roles: [], permissions: [{ module: 'MOD_VIAJES', canRead: true }] },
  } as never)
  mockGet.mockImplementation((url: string) =>
    url.endsWith('/hojas-ruta/h1') ? Promise.resolve(h)
      : url.includes('hojas-ruta?') ? Promise.resolve([{ id: 'h1' }])
      : Promise.reject(new Error(`sin respuesta: ${url}`)),
  )
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(<QueryClientProvider client={qc}><ConsolaChoferScreen /></QueryClientProvider>)
}

beforeEach(() => {
  jest.clearAllMocks()
  useLogisticaStore.getState().reset()
  useHojaRutaGuardada.getState().borrar()
})
afterEach(() => conTema('light'))

describe.each(TEMAS)('consola con un viaje cerrado (%s)', (tema) => {
  beforeEach(() => conTema(tema))

  it.each(['Finalizada', 'Rendida'] as const)('un viaje %s muestra el pie de cerrado y no ofrece reportar ni cerrar', async (nombre) => {
    pintar(hoja(ESTADO[nombre]))
    expect(await screen.findByText('Viaje finalizado.')).toBeTruthy()
    expect(screen.getByLabelText('Cambiar de ruta')).toBeTruthy()
    expect(screen.queryByLabelText('Cerrar viaje')).toBeNull()
    expect(screen.queryByLabelText('Iniciar recorrido')).toBeNull()
    expect(screen.queryByLabelText('¡Llegué!')).toBeNull()
  })

  it.each(['Finalizada', 'Rendida'] as const)('un viaje %s guardado en el teléfono no secuestra la consola', async (nombre) => {
    useHojaRutaGuardada.getState().guardar(hoja(ESTADO[nombre]) as never)
    useLogisticaStore.getState().setActiveTripId('h1')
    mockGet.mockImplementation(() => Promise.reject(new Error('sin señal')))
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    render(<QueryClientProvider client={qc}><ConsolaChoferScreen /></QueryClientProvider>)
    await waitFor(() => expect(useHojaRutaGuardada.getState().hoja).toBeNull())
    expect(useLogisticaStore.getState().activeTripId).toBeNull()
  })

  it('A cobrar hoy: el rótulo se achica y el importe queda en una línea, con la tinta de la tarjeta teal', async () => {
    pintar(hoja(ESTADO.Finalizada, { totalMontoCobrar: 98765432.1 }))
    const rotulo = await screen.findByText('A cobrar hoy')
    expect(StyleSheet.flatten(rotulo.props.style).flexShrink).toBe(1)
    expect(StyleSheet.flatten(rotulo.props.style).color).toBe(themeColors[tema].ink)
    expect(rotulo.props.maxFontSizeMultiplier).toBe(maxFontScale)
    const importe = screen.getByText('$ 98.765.432,10')
    expect(importe.props.numberOfLines).toBe(1)
    expect(importe.props.adjustsFontSizeToFit).toBe(true)
    expect(StyleSheet.flatten(importe.props.style).color).toBe(themeColors[tema].ink)
  })
})
