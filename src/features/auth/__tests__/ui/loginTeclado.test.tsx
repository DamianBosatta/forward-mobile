/** MV-03: con el teclado abierto el texto de ayuda del ingreso se oculta (el pie fijo lo tapaba a medias). */
import React from 'react'
import { render, screen } from '@testing-library/react-native'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import LoginScreen from '../../../../../app/login'
import { useAuth } from '../../hooks/useAuth'
import { TEMAS, conTema } from '@/core/ui/fw/__testing__/tema'

jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 30, bottom: 20, left: 0, right: 0 }),
  SafeAreaProvider: ({ children }: { children: React.ReactNode }) => children,
}))
jest.mock('expo-router', () => ({ useRouter: () => ({ replace: jest.fn() }) }))
jest.mock('@/core/utils/haptics', () => ({ safeHaptics: { impact: jest.fn(), notification: jest.fn(), selection: jest.fn() } }))
let mockResponsive = { isTablet: false }
jest.mock('@/libs/useResponsive', () => ({ useResponsive: () => mockResponsive }))
let mockTeclado = false
jest.mock('@/core/utils/useTecladoVisible', () => ({
  useTecladoVisible: () => mockTeclado,
  useTeclado: () => ({ visible: mockTeclado, arriba: 0 }),
}))
jest.mock('@react-native-community/netinfo', () => ({ __esModule: true, default: { addEventListener: () => () => {} } }))
jest.mock('../../hooks/useAuth', () => ({ useAuth: jest.fn() }))
jest.mock('../../utils/biometrics', () => ({
  isBiometricsAvailable: async () => false,
  hasSavedCredentials: async () => false,
  getBiometricChoice: async () => null,
  getBiometricChoiceFor: async () => null,
  isBiometricLoginEnabled: async () => false,
  saveCredentials: jest.fn(),
  authenticateWithBiometrics: jest.fn(),
}))

const AYUDA = /Olvidaste la contraseña/

const montar = () => {
  ;(useAuth as jest.Mock).mockReturnValue({ login: jest.fn(), isLoading: false, error: null, isLocked: false, failedAttempts: 0 })
  render(<QueryClientProvider client={new QueryClient()}><LoginScreen /></QueryClientProvider>)
}

describe.each(TEMAS)('Ingreso: ayuda con el teclado (%s)', (tema) => {
  beforeEach(() => conTema(tema))

  it('con el teclado cerrado muestra la ayuda', () => {
    mockTeclado = false
    mockResponsive = { isTablet: false }
    montar()
    expect(screen.getByText(AYUDA)).toBeTruthy()
  })

  it('teléfono con el teclado abierto: oculta la ayuda', () => {
    mockTeclado = true
    mockResponsive = { isTablet: false }
    montar()
    expect(screen.queryByText(AYUDA)).toBeNull()
  })

  it('tablet con el teclado abierto: oculta la ayuda', () => {
    mockTeclado = true
    mockResponsive = { isTablet: true }
    montar()
    expect(screen.queryByText(AYUDA)).toBeNull()
  })
})
