import React from 'react'
import { StyleSheet } from 'react-native'
import { render, screen } from '@testing-library/react-native'
import { themeColors, useThemeStore } from '@/libs/theme'
import CustomDrawerContent from '../CustomDrawerContent'

let mockAncho = 390

jest.mock('expo-router', () => ({ useRouter: () => ({ push: jest.fn() }) }))
jest.mock('expo-router/drawer', () => ({ useDrawerStatus: () => 'closed' }))
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 24, bottom: 0, left: 0, right: 0 }) }))
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => ({ width: mockAncho, height: 900, scale: 2, fontScale: 1 }),
}))
jest.mock('@/features/cuenta/hooks/useCerrarSesion', () => ({ useCerrarSesion: () => ({ cerrarSesion: jest.fn() }) }))
jest.mock('@/core/auth/RequirePermission', () => ({ usePermissions: () => ({ canDo: () => true }) }))
jest.mock('@/core/auth/hooks/useAuth', () => ({ useAuth: () => ({ refreshPermissions: jest.fn() }) }))
jest.mock('@/core/auth/store/auth.store', () => ({
  useAuthStore: (seleccion?: (s: unknown) => unknown) => {
    const estado = { isAuthenticated: true, user: { nombre: 'Ana', apellido: 'Gómez', roles: [], permissions: [] } }
    return seleccion ? seleccion(estado) : estado
  },
}))

const menu = () => render(<CustomDrawerContent {...({ state: { routeNames: ['index'], index: 0 } } as any)} />)
const panel = () => StyleSheet.flatten((screen.toJSON() as any).props.style)

describe.each(['light', 'dark'] as const)('menú lateral: fondo según el tema (%s)', (modo) => {
  const c = themeColors[modo]
  beforeEach(() => useThemeStore.setState({ mode: modo }))

  it('teléfono: panel bg y sin franja', () => {
    mockAncho = 390
    menu()
    expect(panel().backgroundColor).toBe(c.bg)
    expect(screen.queryByTestId('menu-franja-barra-de-estado')).toBeNull()
  })

  it('tablet: en claro panel surface, en oscuro bg; sin franja bajo la barra de estado', () => {
    mockAncho = 1280
    menu()
    expect(panel().backgroundColor).toBe(modo === 'light' ? c.surface : c.bg)
    // Los íconos del sistema siguen el tema (app/_layout): sobre el menú claro van oscuros y no hace falta franja.
    expect(screen.queryByTestId('menu-franja-barra-de-estado')).toBeNull()
  })
})
