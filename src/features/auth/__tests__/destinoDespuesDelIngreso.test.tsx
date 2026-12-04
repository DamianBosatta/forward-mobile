/**
 * MA-07 (auditoría 10): un deep link a una pantalla protegida, sin sesión, pasa por /login y vuelve a esa pantalla
 * al iniciar sesión. La guarda sigue decidiendo igual (sin sesión → /login; con sesión en /login → Inicio): solo
 * se acuerda adónde se iba.
 */
import { renderHook } from '@testing-library/react-native'
import { useAuthGuard } from '../../../../hooks/useAuthGuard'
import { tomarDestino } from '@/core/navigation/destinoPostLogin'

const mockReplace = jest.fn()
let mockSegments: string[] = []
let mockPathname = '/'
let mockParams: Record<string, string | string[]> = {}
jest.mock('expo-router', () => ({
  useRouter: () => ({ replace: mockReplace }),
  useSegments: () => mockSegments,
  usePathname: () => mockPathname,
  useGlobalSearchParams: () => mockParams,
  useRootNavigationState: () => ({ key: 'k' }),
}))

let mockAuth = { isAuthenticated: false, isHydrated: true, accessToken: null as string | null }
jest.mock('@/features/auth/store/auth.store', () => ({
  useAuthStore: Object.assign(() => mockAuth, { getState: () => mockAuth }),
}))
jest.mock('@/features/auth/hooks/useAuth', () => ({ useAuth: () => ({ refreshPermissions: jest.fn().mockResolvedValue(true) }) }))
jest.mock('@/features/auth/lib/cerrarSesion', () => ({ cerrarSesion: jest.fn() }))
jest.mock('@/core/api/client', () => ({ configureApiClient: jest.fn() }))

beforeEach(() => {
  mockReplace.mockReset()
  tomarDestino()
  mockAuth = { isAuthenticated: false, isHydrated: true, accessToken: null }
  mockParams = {}
})

describe('la guarda recuerda adónde se iba', () => {
  it('sin sesión en una pantalla protegida: guarda la ruta con sus parámetros y manda a /login', () => {
    mockSegments = ['(tabs)', 'ventas', '[id]']
    mockPathname = '/ventas/abc'
    mockParams = { id: 'abc', tab: 'pagos' }
    renderHook(() => useAuthGuard())
    expect(mockReplace).toHaveBeenCalledWith('/login')
    expect(tomarDestino()).toBe('/ventas/abc?id=abc&tab=pagos')
  })

  it('en el propio /login no guarda nada', () => {
    mockSegments = ['login']
    mockPathname = '/login'
    renderHook(() => useAuthGuard())
    expect(mockReplace).not.toHaveBeenCalled()
    expect(tomarDestino()).toBeNull()
  })

  it('con sesión en /login sigue yendo a Inicio, como antes', () => {
    mockAuth = { isAuthenticated: true, isHydrated: true, accessToken: 't' }
    mockSegments = ['login']
    mockPathname = '/login'
    renderHook(() => useAuthGuard())
    expect(mockReplace).toHaveBeenCalledWith('/(tabs)')
  })
})
