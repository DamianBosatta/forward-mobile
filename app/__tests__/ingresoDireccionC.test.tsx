/** Ingreso en dirección C: campos con borde a la vista, pesos del tema y, en tablet, panel de marca que sigue el tema. */
import React from 'react'
import { render, screen } from '@testing-library/react-native'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import LoginScreen from '../login'
import { radii, themeColors, typeScale, useThemeStore } from '@/libs/theme'

jest.mock('expo-router', () => ({ useRouter: () => ({ replace: jest.fn() }) }))
jest.mock('@/core/utils/haptics', () => ({ safeHaptics: { impact: jest.fn(), notification: jest.fn(), selection: jest.fn() } }))

let mockResponsive = { isTablet: false }
jest.mock('@/libs/useResponsive', () => ({ useResponsive: () => mockResponsive }))
jest.mock('@react-native-community/netinfo', () => ({ __esModule: true, default: { addEventListener: () => () => {} } }))

jest.mock('@/core/auth/hooks/useAuth', () => ({
  useAuth: () => ({ login: jest.fn(), entrarConPermiso: jest.fn(), isLoading: false, error: null, isLocked: false, failedAttempts: 0 }),
}))
jest.mock('@/core/auth/utils/biometrics', () => ({
  isBiometricsAvailable: async () => false,
  getBiometricChoiceFor: async () => null,
  isBiometricLoginEnabled: async () => false,
  readPermission: async () => ({ status: 'cancelled' }),
  forgetBiometricLogin: async () => undefined,
  deleteStoredPassword: async () => undefined,
  takeReactivateNotice: async () => false,
}))

const abrir = () =>
  render(
    <QueryClientProvider client={new QueryClient()}>
      <LoginScreen />
    </QueryClientProvider>,
  )

/** Estilo del primer ancestro que define `clave`. */
function estiloCon(el: { parent: any }, clave: string) {
  for (let n = el.parent; n; n = n.parent) {
    const estilo = Object.assign({}, ...[n.props.style].flat(Infinity).filter(Boolean))
    if (estilo[clave] !== undefined) return estilo
  }
  return {}
}
const plano = (estilo: unknown) => Object.assign({}, ...[estilo].flat(Infinity).filter(Boolean))

describe.each(['light', 'dark'] as const)('ingreso en dirección C (%s)', (modo) => {
  const c = themeColors[modo]
  beforeEach(() => {
    mockResponsive = { isTablet: false }
    useThemeStore.setState({ mode: modo })
  })

  it('el campo tiene borde de control en reposo y el rótulo pesa lo que dice el tema', () => {
    abrir()
    expect(estiloCon(screen.getByLabelText('Usuario o email'), 'borderColor')).toMatchObject({
      borderColor: c.borderStrong,
      borderRadius: radii.campo,
      backgroundColor: c.surface,
    })
    expect(plano(screen.getByText('Usuario o email').props.style)).toMatchObject({
      color: c.text,
      fontFamily: typeScale.cuerpoDestacado.fontFamily,
      fontWeight: typeScale.cuerpoDestacado.fontWeight,
    })
  })

  it('en tablet el panel de marca sigue el tema, para que se lean los íconos de la barra de estado', () => {
    mockResponsive = { isTablet: true }
    abrir()
    expect(plano(screen.getByTestId('login-panel').props.style)).toMatchObject({ backgroundColor: c.surface, borderRightColor: c.border })
    expect(plano(screen.getByText('Forward').props.style).color).toBe(c.text)
    expect(plano(screen.getByText('Forward Distribuidora').props.style).color).toBe(c.textSecondary)
  })
})
