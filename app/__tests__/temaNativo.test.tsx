// The theme chosen in the app also reaches what Android and iOS paint themselves (dialogs, pickers, keyboard), through
// React Native's Appearance. "Como el teléfono" removes the override so the app keeps following the phone.
import React from 'react'
import { Appearance, Text, View } from 'react-native'
import { act, renderRouter, screen } from 'expo-router/testing-library'
import { useAuthStore } from '@/core/auth/store/auth.store'
import { useThemeStore, type ThemeMode } from '@/libs/theme'

jest.mock('expo-font', () => ({ ...jest.requireActual('expo-font'), useFonts: () => [true, null] }))
// The global mock lacks SafeAreaView, which the router's default navigator wrapper needs.
jest.mock('react-native-safe-area-context', () => require('react-native-safe-area-context/jest/mock').default)

// Background work mounted next to the Stack: it needs native modules and takes no part in the theme.
jest.mock('@/features/notificaciones', () => ({ AvisosAlVolver: () => null, PushDeAvisos: () => null }))
jest.mock('@/core/realtime/AvisosEnVivo', () => ({ AvisosEnVivo: () => null }))
jest.mock('@/features/venta-sin-senal', () => ({ EnvioVentasSinSenal: () => null }))
jest.mock('@/features/logistica/cola', () => ({ EnvioConsolaSinSenal: () => null }))
jest.mock('@react-native-community/netinfo', () => {
  const conRed = { addEventListener: () => () => {}, fetch: async () => ({ isConnected: true }) }
  return { __esModule: true, default: conRed, ...conRed, useNetInfo: () => ({ isConnected: true, isInternetReachable: true }) }
})

// Importing the whole root layout is slow the first time.
jest.setTimeout(120_000)

const elegir = (mode: ThemeMode) => act(() => { useThemeStore.setState({ mode }) })

async function arrancar() {
  useAuthStore.setState({ isHydrated: true, isAuthenticated: false })
  renderRouter(
    { _layout: jest.requireActual('../_layout'), login: () => <Text>login</Text>, '(tabs)/index': () => <View /> },
    { initialUrl: '/login' },
  )
  // renderRouter installs fake timers: flush microtasks only, so the stored theme and API URL resolve.
  await act(async () => {})
  expect(screen.getByText('login')).toBeTruthy()
}

afterEach(() => {
  jest.restoreAllMocks()
  useThemeStore.setState({ mode: 'system' })
})

it('passes the chosen theme to the native side, and releases it with "Como el teléfono"', async () => {
  const fijar = jest.spyOn(Appearance, 'setColorScheme').mockImplementation(() => {})
  await arrancar()
  expect(fijar).toHaveBeenLastCalledWith('unspecified')

  elegir('dark')
  expect(fijar).toHaveBeenLastCalledWith('dark')

  elegir('light')
  expect(fijar).toHaveBeenLastCalledWith('light')

  elegir('system')
  expect(fijar).toHaveBeenLastCalledWith('unspecified')
})
