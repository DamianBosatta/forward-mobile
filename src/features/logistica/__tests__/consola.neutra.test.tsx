import React from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, within } from '@testing-library/react-native'
import { StyleSheet } from 'react-native'
import { useAuthStore } from '@/core/auth/store/auth.store'
import { useLogisticaStore } from '@/features/logistica/store/logistica.store'
import { radii, themeColors } from '@/libs/theme'
import { TEMAS, conTema, estilo } from '@/core/ui/fw/__testing__/tema'
import ConsolaChoferScreen from '../../../../app/(tabs)/logistica/consola'

const mockGet = jest.fn()
jest.mock('@/core/api/client', () => ({
  ...jest.requireActual('@/core/api/client'),
  API_URL: 'http://api.test',
  api: { get: (url: string) => mockGet(url), post: jest.fn(() => Promise.resolve([])) },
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

const HOJA = {
  id: 'h1', choferId: 'u1', estado: 2, fechaSalida: '2026-10-07T11:00:00Z', totalMontoCobrar: 130000,
  detalles: [{ id: 'p1', orden: 1, ventaId: 'v', clienteNombre: 'Abel', direccion: 'Calle 1', telefono: '1', cantidadBultos: 1, montoTotal: 10, latitud: 0, longitud: 0, estado: 1 }],
}

function pintar(hoja: unknown = HOJA, lista: unknown[] = [{ id: 'h1' }]) {
  useAuthStore.setState({ user: { id: 'u1', username: 'c', nombre: 'C', apellido: 'C', roles: [], permissions: [{ module: 'MOD_VIAJES', canRead: true }] } } as never)
  mockGet.mockImplementation((url: string) =>
    url.endsWith('/hojas-ruta/h1') ? Promise.resolve(hoja)
      : url.includes('hojas-ruta?') ? Promise.resolve(lista)
      : Promise.reject(new Error(`sin respuesta: ${url}`)),
  )
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(<QueryClientProvider client={qc}><ConsolaChoferScreen /></QueryClientProvider>)
}

beforeEach(() => { useLogisticaStore.getState().reset() })

describe.each(TEMAS)('consola del chofer, resumen del viaje (%s)', (tema) => {
  beforeEach(() => conTema(tema))
  const c = themeColors[tema]

  it('es plano, con una línea abajo, y conserva sus datos', async () => {
    pintar()
    const resumen = await screen.findByTestId('consola-progreso')
    const e = estilo(resumen)
    expect(e.backgroundColor).toBeUndefined()
    expect(e.borderWidth ?? 0).toBe(0)
    expect(e.borderBottomWidth).toBe(1)
    expect(e.borderColor).toBe(c.border)
    expect(within(resumen).getByText('0 de 1 entregadas')).toBeTruthy()
    expect(within(resumen).getByText('A cobrar hoy')).toBeTruthy()
    expect(within(resumen).getByText('$ 130.000,00')).toBeTruthy()
    expect(within(resumen).getByLabelText('Entregas hechas')).toBeTruthy()
  })
})

/** Rellenos de las cajas dibujadas directamente sobre la pantalla. */
const rellenos = (radio: number) =>
  screen.UNSAFE_root
    .findAll((n) => typeof n.type === 'string' && StyleSheet.flatten(n.props.style)?.borderRadius === radio)
    .map((n) => StyleSheet.flatten(n.props.style).backgroundColor)

describe.each(TEMAS)('consola del chofer, ningún bloque queda del color de su fondo (%s)', (tema) => {
  beforeEach(() => conTema(tema))
  const c = themeColors[tema]

  it('los bloques de carga, sobre el fondo de la pantalla', () => {
    mockGet.mockImplementation(() => new Promise(() => {}))
    useAuthStore.setState({ user: { id: 'u1', roles: [], permissions: [{ module: 'MOD_VIAJES', canRead: true }] } } as never)
    render(<QueryClientProvider client={new QueryClient()}><ConsolaChoferScreen /></QueryClientProvider>)
    const bloques = screen
      .getByLabelText('Cargando la hoja de ruta')
      .findAll((n) => typeof n.type === 'string' && StyleSheet.flatten(n.props.style)?.height !== undefined && StyleSheet.flatten(n.props.style)?.backgroundColor === c.surface)
    expect(bloques.length).toBeGreaterThanOrEqual(3)
    expect(c.surface).not.toBe(c.bg)
  })

  it('el círculo del día sin viaje, sobre el fondo de la pantalla', async () => {
    pintar(HOJA, [])
    await screen.findByText('Hoy no tenés viaje')
    expect(rellenos(radii.pastilla)).toContain(c.surface)
    expect(c.surface).not.toBe(c.bg)
  })

  it('«Cancelar», dentro de la hoja de cierre', async () => {
    pintar({ ...HOJA, detalles: [{ ...HOJA.detalles[0], estado: 2 }] })
    fireEvent.press(await screen.findByRole('button', { name: 'Cerrar viaje' }))
    expect(estilo(screen.getByRole('button', { name: 'Cancelar' })).backgroundColor).not.toBe(c.surface)
  })
})
