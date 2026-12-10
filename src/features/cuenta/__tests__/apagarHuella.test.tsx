/**
 * Turning "Entrar con huella" off in Mi cuenta: the switch goes off at once, and the notice only says the permission was
 * revoked when the server did it. Real screen, fingerprint module and stores; the phone and the HTTP client are doubles.
 */
import React from 'react'
import { act, render, screen, userEvent, waitFor } from '@testing-library/react-native'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { Alert } from 'react-native'

const mockPost = jest.fn()
const mockDelete = jest.fn()
jest.mock('@/core/api/client', () => {
  class ApiError extends Error {
    status: number
    constructor(status: number, message: string) { super(message); this.status = status }
  }
  return {
    ApiError,
    API_URL: 'https://api.forward-gestion.com.ar',
    ENV_PROD: 'https://api.forward-gestion.com.ar', ENV_LOCAL: 'http://local',
    setApiUrl: jest.fn(),
    api: { post: (url: string, body: unknown) => mockPost(url, body), get: async () => [], delete: (url: string) => mockDelete(url) },
  }
})
jest.mock('@/features/notificaciones', () => ({
  ...jest.requireActual('@/features/notificaciones'),
  darDeBajaPushAntesDeSalir: async () => {},
}))
jest.mock('expo-router', () => ({ useRouter: () => ({ push: jest.fn(), replace: jest.fn() }) }))
jest.mock('expo-router/react-navigation', () => ({ useNavigation: () => ({ dispatch: jest.fn() }), DrawerActions: { openDrawer: jest.fn() } }))
jest.mock('expo-constants', () => ({ __esModule: true, default: { deviceName: 'Moto G54', expoConfig: { version: '1.4.0' } } }))
jest.mock('expo-application', () => ({ nativeBuildVersion: '12' }))
jest.mock('expo-updates', () => ({ isEnabled: false, isEmbeddedLaunch: true, updateId: null, createdAt: null }))
jest.mock('@/libs/useResponsive', () => ({ useResponsive: () => ({ width: 390, isTablet: false, isTabletLandscape: false, isLarge: false }) }))
jest.mock('@/core/utils/haptics', () => ({ safeHaptics: { impact: jest.fn(), notification: jest.fn(), selection: jest.fn() } }))
jest.mock('expo-local-authentication', () => ({ hasHardwareAsync: async () => true, isEnrolledAsync: async () => true }))
jest.mock('expo-secure-store', () => {
  const store = new Map<string, string>()
  return {
    __store: store,
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => { store.set(k, v) },
    getItemAsync: async (k: string) => store.get(k) ?? null,
    setItemAsync: async (k: string, v: string) => { store.set(k, v) },
    deleteItemAsync: jest.fn(async (k: string) => { store.delete(k) }),
  }
})

import PerfilScreen from '../../../../app/(tabs)/perfil'
import { ApiError } from '@/core/api/client'
import { useAuthStore } from '@/features/auth/store/auth.store'
import { savePermission } from '@/features/auth/utils/biometrics'

const mockDeleteItemAsync = jest.requireMock('expo-secure-store').deleteItemAsync as jest.Mock
const PIDE_LA_CLAVE = 'Huella apagada. Si entraste con tu huella, en un rato te vamos a pedir la contraseña.'
const SIN_ANULAR = 'Huella apagada en este teléfono, pero no pudimos anular el permiso en el servidor. Lo volvemos a intentar la próxima vez que entres.'
const falla = (status: number) => new ApiError(status, `${status}`)
const interruptor = () => screen.getByRole('switch', { name: 'Entrar con huella' })
const prendida = () => interruptor().props.accessibilityState.checked

async function apagar() {
  await savePermission({ id: 'p-1', permiso: 'S', usuario: 'eparraquini', venceEn: '' })
  render(<QueryClientProvider client={new QueryClient()}><PerfilScreen /></QueryClientProvider>)
  await waitFor(() => expect(prendida()).toBe(true))
  await userEvent.press(interruptor())
}

beforeEach(() => {
  mockPost.mockReset().mockResolvedValue(true)
  mockDelete.mockReset().mockResolvedValue(undefined)
  useAuthStore.setState({
    isAuthenticated: true, accessToken: 'a', refreshToken: 'r',
    user: { id: 'u1', username: 'eparraquini', email: 'ep@forward.com.ar', nombre: 'Emanuel', roles: ['Vendedor'], permissions: [] } as never,
  })
})

it('the server revoked it: announces that the password may be asked soon', async () => {
  await apagar()
  expect(await screen.findByText(PIDE_LA_CLAVE)).toBeTruthy()
  expect(mockDelete).toHaveBeenCalledWith('/api/v1/Sessions/p-1')
  expect(prendida()).toBe(false)
})

it.each([
  ['answers 500', () => falla(500)],
  ['is out of reach', () => new TypeError('Network request failed')],
])('the server %s: it is off on the phone, and says it was not revoked yet', async (_caso, error) => {
  mockDelete.mockRejectedValue(error())
  await apagar()
  expect(await screen.findByText(SIN_ANULAR)).toBeTruthy()
  expect(screen.queryByText(PIDE_LA_CLAVE)).toBeNull()
  expect(prendida()).toBe(false)
})

it('while the server does not answer the switch is already off and nothing is claimed', async () => {
  let soltar: () => void = () => {}
  mockDelete.mockReturnValue(new Promise<void>((r) => { soltar = r }))
  await apagar()
  await waitFor(() => expect(mockDelete).toHaveBeenCalled())
  expect(prendida()).toBe(false)
  expect(screen.queryByText(/Huella apagada/)).toBeNull()
  await act(async () => { soltar() })
  expect(await screen.findByText(PIDE_LA_CLAVE)).toBeTruthy()
})

it('turned on again before the server answers: the late answer does not cover the new notice', async () => {
  let soltar: () => void = () => {}
  mockDelete.mockReturnValue(new Promise<void>((r) => { soltar = r }))
  mockPost.mockResolvedValue({ id: 'p-2', permiso: 'S2', venceEn: '' })
  await apagar()
  await waitFor(() => expect(prendida()).toBe(false))
  await userEvent.press(interruptor())
  await userEvent.type(screen.getByLabelText('Contraseña'), 'clave')
  await userEvent.press(screen.getByRole('button', { name: 'Activar huella' }))
  expect(await screen.findByText('Listo: la próxima vez podés entrar con tu huella.')).toBeTruthy()
  await act(async () => { soltar() })
  expect(screen.getByText('Listo: la próxima vez podés entrar con tu huella.')).toBeTruthy()
  expect(prendida()).toBe(true)
})

it('the phone could not delete it: the switch stays on and says so', async () => {
  await savePermission({ id: 'p-1', permiso: 'S', usuario: 'eparraquini', venceEn: '' })
  render(<QueryClientProvider client={new QueryClient()}><PerfilScreen /></QueryClientProvider>)
  await waitFor(() => expect(prendida()).toBe(true))
  mockDeleteItemAsync.mockRejectedValueOnce(new Error('keystore'))
  await userEvent.press(interruptor())
  expect(await screen.findByText('No pudimos apagar la huella. Probá de nuevo.')).toBeTruthy()
  expect(prendida()).toBe(true)
  expect(mockDelete).not.toHaveBeenCalled()
})

it('signing out when the server fails tells the person it was closed only here', async () => {
  const alerta = jest.spyOn(Alert, 'alert').mockImplementation(() => {})
  mockPost.mockRejectedValue(falla(500))
  render(<QueryClientProvider client={new QueryClient()}><PerfilScreen /></QueryClientProvider>)
  await userEvent.press(screen.getByRole('button', { name: 'Cerrar sesión' }))
  await userEvent.press(screen.getByTestId('confirmar-cerrar-sesion'))
  await waitFor(() => expect(alerta).toHaveBeenCalledWith('Sesión cerrada solo aquí', expect.any(String)))
  alerta.mockRestore()
})
