/** «No se pudo cambiar de servidor» sale en la ventana de la app (inventario, fila 8). */
import React from 'react'
import { Alert } from 'react-native'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, fireEvent, render, screen } from '@testing-library/react-native'
import { AnfitrionDeAvisos, atrasDeAndroid, botonesDelAviso, enPlataforma, pasarPausa, tocarBoton, ventana } from '@/core/avisos/testing/avisosEnPrueba'
import { setApiUrl } from '@/core/api/client'
import { useAuthStore } from '@/core/auth/store/auth.store'
import PerfilScreen from '../../../../app/(tabs)/perfil'

const mockPost = jest.fn()
jest.mock('@/core/api/client', () => ({
  API_URL: 'https://api.forward-gestion.com.ar',
  ENV_PROD: 'https://api.forward-gestion.com.ar', ENV_LOCAL: 'http://local',
  setApiUrl: jest.fn(),
  api: { post: (url: string, body: unknown) => mockPost(url, body), get: async () => [], delete: async () => {} },
}))
jest.mock('@/features/notificaciones', () => ({
  ...jest.requireActual('@/features/notificaciones'),
  darDeBajaPushAntesDeSalir: async () => {},
}))
const mockReplace = jest.fn()
jest.mock('expo-router', () => ({ useRouter: () => ({ push: jest.fn(), replace: mockReplace }) }))
jest.mock('expo-constants', () => ({ __esModule: true, default: { expoConfig: { version: '1.4.0' } } }))
jest.mock('expo-application', () => ({ nativeBuildVersion: '12' }))
jest.mock('expo-updates', () => ({ isEnabled: false, isEmbeddedLaunch: true, updateId: null, createdAt: null }))
jest.mock('@/core/auth/utils/biometrics', () => ({
  isBiometricsAvailable: async () => false,
  isBiometricLoginEnabled: async () => false,
  forgetBiometricLogin: async () => {},
}))
jest.mock('expo-router/react-navigation', () => ({ useNavigation: () => ({ dispatch: jest.fn() }), DrawerActions: { openDrawer: jest.fn() } }))
jest.mock('@/libs/useResponsive', () => ({ useResponsive: () => ({ width: 390, isTablet: false, isTabletLandscape: false, isLarge: false }) }))
jest.mock('@/core/utils/haptics', () => ({ safeHaptics: { impact: jest.fn(), notification: jest.fn() } }))

const TITULO = 'No se pudo cambiar de servidor'
const asentar = () => act(async () => { for (let i = 0; i < 20; i++) await Promise.resolve() })

/** Elige el servidor Local, confirma, y el cambio de URL falla con `falla`. */
async function cambiarYFallar(falla: unknown) {
  jest.mocked(setApiUrl).mockRejectedValueOnce(falla)
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } })
  render(<AnfitrionDeAvisos><QueryClientProvider client={qc}><PerfilScreen /></QueryClientProvider></AnfitrionDeAvisos>)
  await asentar()
  fireEvent.press(screen.getByRole('radio', { name: 'Local' }))
  fireEvent.press(screen.getByRole('button', { name: 'Cambiar y salir' }))
  await asentar()
}

beforeEach(() => {
  jest.useFakeTimers()
  jest.spyOn(Alert, 'alert').mockImplementation(() => {})
  mockPost.mockReset().mockResolvedValue(true)
  mockReplace.mockClear()
  jest.mocked(setApiUrl).mockReset()
  ;(globalThis as { __DEV__?: boolean }).__DEV__ = true
  useAuthStore.setState({
    isAuthenticated: true,
    user: { id: 'u1', username: 'prueba', email: 'prueba@forward.test', nombre: 'Persona', apellido: 'Prueba', roles: [], permissions: [] },
  } as never)
})
afterEach(() => {
  jest.useRealTimers()
  jest.restoreAllMocks()
})

describe('falla al cambiar de servidor en Android', () => {
  enPlataforma('android')

  it.each([
    ['con el mensaje del error', new Error('disco lleno'), 'disco lleno'],
    ['sin mensaje', 'algo raro', 'Probá de nuevo.'],
  ])('avisa en la ventana de la app, %s', async (_caso, falla, mensaje) => {
    await cambiarYFallar(falla)
    expect(ventana().getByText(TITULO)).toBeTruthy()
    expect(ventana().getByText(mensaje)).toBeTruthy()
    expect(botonesDelAviso()).toEqual(['OK'])
    expect(Alert.alert).not.toHaveBeenCalled()
  })

  it('«OK» solo cierra: no reintenta ni sale', async () => {
    await cambiarYFallar(new Error('disco lleno'))
    tocarBoton('OK')
    await asentar()
    pasarPausa()
    expect(botonesDelAviso()).toEqual([])
    expect(setApiUrl).toHaveBeenCalledTimes(1)
    expect(mockPost).toHaveBeenCalledTimes(1)
    expect(mockReplace).not.toHaveBeenCalled()
  })

  it('el atrás de Android no la cierra', async () => {
    await cambiarYFallar(new Error('disco lleno'))
    atrasDeAndroid()
    pasarPausa()
    expect(botonesDelAviso()).toEqual(['OK'])
  })
})

describe('falla al cambiar de servidor en iPhone', () => {
  enPlataforma('ios')

  it('usa el aviso nativo con los mismos argumentos, sin ventana de la app', async () => {
    await cambiarYFallar(new Error('disco lleno'))
    expect((Alert.alert as jest.Mock).mock.calls).toEqual([[TITULO, 'disco lleno']])
    expect(botonesDelAviso()).toEqual([])
  })
})
