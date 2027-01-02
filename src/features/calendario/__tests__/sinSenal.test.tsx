// S11: calendar sheets and pickers with a paused query say "no signal".
import React from 'react'
import { onlineManager, QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, render, screen, userEvent } from '@testing-library/react-native'
import { useAuthStore } from '@/core/auth/store/auth.store'
import { CalendarioScreen } from '../CalendarioScreen'
import { ElegirCliente } from '../ElegirCliente'

const mockGet = jest.fn()
jest.mock('@/core/api/client', () => ({ API_URL: 'http://api.test', api: { get: (url: string) => mockGet(url) } }))
jest.mock('expo-router', () => ({ useRouter: () => ({ push: jest.fn() }) }))
jest.mock('@/libs/useResponsive', () => ({ useResponsive: () => ({ width: 390, isTablet: false, isTabletLandscape: false }) }))
jest.mock('expo-router/react-navigation', () => ({
  useNavigation: () => ({ dispatch: jest.fn() }),
  DrawerActions: { openDrawer: jest.fn() },
  useFocusEffect: (cb: () => void) => require('react').useEffect(cb, []),
}))
const NO_HAY_SENAL = /no hay señal|sin conexión/i
const ID = '11111111-1111-1111-1111-111111111111'
const CAJA = { clave: 'evento:' + ID + ':2026-10-09', origenId: ID, origen: 'Manual', tipo: 'Manual', estado: 'Pendiente', esFinanciero: false, fecha: '2026-10-09', titulo: 'Rendir la caja' }

const pintar = (ui: React.ReactElement) =>
  render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>{ui}</QueryClientProvider>)
const sinSenal = () => act(() => { onlineManager.setOnline(false) })

beforeEach(() => {
  useAuthStore.setState({ user: { id: 'u1', username: 'g', roles: ['Empleado'], permissions: [] } } as never)
  jest.spyOn(Date, 'now').mockReturnValue(Date.parse('2026-10-09T15:00:00Z'))
  mockGet.mockReset().mockImplementation(async () => [CAJA])
})
afterEach(() => { act(() => onlineManager.setOnline(true)); jest.restoreAllMocks() })

it('detalle de un evento: sin señal lo dice y deja cerrar', async () => {
  pintar(<CalendarioScreen />)
  const fila = await screen.findByLabelText('Rendir la caja, Pendiente')
  sinSenal()
  await userEvent.press(fila)
  expect(await screen.findByText(NO_HAY_SENAL)).toBeTruthy()
  expect(screen.getByRole('button', { name: 'Cerrar' })).toBeTruthy()
})

it('tarea nueva: sin señal avisa que la lista de personas no cargó', async () => {
  useAuthStore.setState({ user: { id: 'u1', username: 'g', roles: ['Empleado'], permissions: [{ module: 'CAP_ASIGNAR_TAREAS', canRead: true }] } } as never)
  pintar(<CalendarioScreen />)
  await screen.findByLabelText('Rendir la caja, Pendiente')
  sinSenal()
  await userEvent.press(screen.getByLabelText('Nueva tarea'))
  expect(await screen.findByText(NO_HAY_SENAL)).toBeTruthy()
})

it('elegir cliente: sin señal no dice que ninguno coincide', async () => {
  sinSenal()
  pintar(<ElegirCliente valor={null} onCambiar={jest.fn()} />)
  expect(await screen.findByText(NO_HAY_SENAL)).toBeTruthy()
  expect(screen.queryByText('Ningún cliente coincide con la búsqueda.')).toBeNull()
})
