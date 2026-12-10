/**
 * The fingerprint decision and permission belong to one username (audit tranche 1, S2). A forced logout deletes
 * them (M9, SEG-04, owner's decision #23). A manual logout keeps them, so when someone else signs in with a
 * password on that phone the previous person's permission goes, and the offer shows for the new person.
 */
import React from 'react'
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'

jest.mock('expo-secure-store', () => {
  const store = new Map<string, string>()
  return {
    __store: store,
    AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY: 0,
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => { store.set(k, v) },
    getItemAsync: async (k: string) => store.get(k) ?? null,
    setItemAsync: async (k: string, v: string) => { store.set(k, v) },
    deleteItemAsync: async (k: string) => { store.delete(k) },
  }
})
const mockSecure: Map<string, string> = jest.requireMock('expo-secure-store').__store
jest.mock('expo-local-authentication', () => ({ hasHardwareAsync: async () => true, isEnrolledAsync: async () => true }))
const mockReplace = jest.fn()
jest.mock('expo-router', () => ({ useRouter: () => ({ replace: mockReplace }) }))
jest.mock('@/core/utils/haptics', () => ({ safeHaptics: { impact: jest.fn(), notification: jest.fn(), selection: jest.fn() } }))
jest.mock('@/libs/useResponsive', () => ({ useResponsive: () => ({ isTablet: false }) }))
jest.mock('@react-native-community/netinfo', () => ({
  __esModule: true,
  default: { addEventListener: () => () => {} },
}))
jest.mock('../../hooks/useAuth', () => ({ useAuth: jest.fn() }))

import LoginScreen from '../../../../../app/login'
import { useAuth } from '../../hooks/useAuth'
import { cerrarSesion } from '../../lib/cerrarSesion'
import { useAuthStore } from '../../store/auth.store'
import { useOfertaDeHuella } from '../../store/ofertaDeHuella.store'
import { hasSavedPermission, savePermission } from '../../utils/biometrics'

const PERMISO = 'forward_biometric_permiso'
const DE_ANA = { id: 'p-ana', permiso: 'permisoDeAna', usuario: 'ana.g', venceEn: '2027-03-10T00:00:00Z' }
const sinRastroDeAna = () => expect(JSON.stringify([...mockSecure])).not.toMatch(/ana\.g|p-ana|permisoDeAna/)

beforeEach(() => {
  mockSecure.clear()
  mockReplace.mockClear()
  useOfertaDeHuella.getState().descartar()
  ;(useAuth as jest.Mock).mockReturnValue({
    login: jest.fn().mockResolvedValue(true), isLoading: false, error: null, isLocked: false, failedAttempts: 0,
  })
})

it('A entered with the fingerprint; a forced logout deletes it: no "Entrar con huella", and B is asked', async () => {
  useAuthStore.setState({ isAuthenticated: true, accessToken: 't1', refreshToken: 'r1', permisoDeOrigen: DE_ANA.id })
  await savePermission(DE_ANA)
  await cerrarSesion({ forzado: true })
  expect(mockSecure.has(PERMISO)).toBe(false)
  expect(await hasSavedPermission()).toBe(false)

  render(<QueryClientProvider client={new QueryClient()}><LoginScreen /></QueryClientProvider>)
  await screen.findByRole('button', { name: 'Ingresar' })
  expect(screen.queryByRole('button', { name: 'Entrar con huella' })).toBeNull()
  fireEvent.changeText(screen.getByLabelText('Usuario o email'), 'beto.r')
  fireEvent.changeText(screen.getByLabelText('Contraseña'), 'deBeto')
  fireEvent.press(screen.getByRole('button', { name: 'Ingresar' }))

  await waitFor(() => expect(useOfertaDeHuella.getState().pendiente).toEqual({ username: 'beto.r', password: 'deBeto' }))
  expect(mockSecure.has(PERMISO)).toBe(false)
})

it('A signed out and the fingerprint stayed: B logs in with a password, A\'s permission goes, B is asked', async () => {
  useAuthStore.setState({ isAuthenticated: true, accessToken: 't1', refreshToken: 'r1' })
  await savePermission(DE_ANA)
  await cerrarSesion()
  expect(await hasSavedPermission()).toBe(true)

  render(<QueryClientProvider client={new QueryClient()}><LoginScreen /></QueryClientProvider>)
  expect(await screen.findByRole('button', { name: 'Entrar con huella' })).toBeTruthy()
  fireEvent.changeText(screen.getByLabelText('Usuario o email'), 'beto.r')
  fireEvent.changeText(screen.getByLabelText('Contraseña'), 'deBeto')
  fireEvent.press(screen.getByRole('button', { name: 'Ingresar' }))

  await waitFor(() => expect(useOfertaDeHuella.getState().pendiente).toEqual({ username: 'beto.r', password: 'deBeto' }))
  sinRastroDeAna()
  expect(await hasSavedPermission()).toBe(false)
})

const entrarConContrasenia = async (usuario: string, clave: string) => {
  const vista = render(<QueryClientProvider client={new QueryClient()}><LoginScreen /></QueryClientProvider>)
  fireEvent.changeText(screen.getByLabelText('Usuario o email'), usuario)
  fireEvent.changeText(screen.getByLabelText('Contraseña'), clave)
  fireEvent.press(screen.getByRole('button', { name: 'Ingresar' }))
  return vista
}

it('A signs in again with the password: the permission stays and nothing is asked', async () => {
  await savePermission(DE_ANA)
  await entrarConContrasenia('Ana.G', 'deAna')
  await waitFor(() => expect(mockReplace).toHaveBeenCalled())
  expect(JSON.parse(mockSecure.get(PERMISO)!)).toEqual(DE_ANA)
  expect(useOfertaDeHuella.getState().pendiente).toBeNull()
})

it('A\'s password left by an older build: it is never read nor sent, and B is asked', async () => {
  mockSecure.set('forward_biometric_credentials', JSON.stringify({ username: 'ana.g', password: 'claveDeAna' }))
  mockSecure.set('forward_biometric_saved', 'true')
  mockSecure.set('forward_biometric_enabled', 'true')
  mockSecure.set('forward_biometric_user', 'ana.g')
  await entrarConContrasenia('beto.r', 'deBeto')
  await waitFor(() => expect(useOfertaDeHuella.getState().pendiente).toEqual({ username: 'beto.r', password: 'deBeto' }))
  expect(JSON.stringify([...mockSecure])).not.toMatch(/ana\.g|claveDeAna/)
})
