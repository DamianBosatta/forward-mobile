// Phones stay in portrait and tablets rotate freely (Sentry ANR FORWARD-MOBILE-1H). Renders the REAL root layout with
// stub screens and reads the orientation react-native-screens receives for each native screen.
import path from 'path'
import React from 'react'
import { Dimensions, Platform, Text, View } from 'react-native'
import { act, renderRouter, screen } from 'expo-router/testing-library'
import { useAuthStore } from '@/core/auth/store/auth.store'
import { useThemeStore } from '@/libs/theme'

jest.mock('../../../../global.css', () => ({}))
jest.mock('expo-font', () => ({ ...jest.requireActual('expo-font'), useFonts: () => [true, null] }))
// The global mock lacks SafeAreaView, which the router's default navigator wrapper needs.
jest.mock('react-native-safe-area-context', () => require('react-native-safe-area-context/jest/mock').default)

// Background work mounted next to the Stack: it needs native modules and takes no part in orientation.
jest.mock('@/features/notificaciones', () => ({ AvisosAlVolver: () => null, PushDeAvisos: () => null }))
jest.mock('@/core/realtime/AvisosEnVivo', () => ({ AvisosEnVivo: () => null }))
jest.mock('@/features/venta-sin-senal', () => ({ EnvioVentasSinSenal: () => null }))
jest.mock('@/features/logistica/cola', () => ({ EnvioConsolaSinSenal: () => null }))
jest.mock('@react-native-community/netinfo', () => {
  const sinRed = { addEventListener: () => () => {}, fetch: async () => ({ isConnected: true }) }
  return { __esModule: true, default: sinRed, ...sinRed, useNetInfo: () => ({ isConnected: true, isInternetReachable: true }) }
})

// Importing the whole root layout is slow the first time.
jest.setTimeout(120_000)

const RAIZ = path.join(__dirname, '..', '..', '..', '..', 'app', '_layout')

const medir = (width: number, height: number) =>
  jest.spyOn(Dimensions, 'get').mockReturnValue({ width, height, scale: 1, fontScale: 1 })

async function arrancar() {
  useAuthStore.setState({ isHydrated: true, isAuthenticated: false })
  renderRouter(
    { _layout: jest.requireActual(RAIZ), login: () => <Text>login</Text>, '(tabs)/index': () => <View /> },
    { initialUrl: '/login' },
  )
  // renderRouter installs fake timers: flush microtasks only, so the stored theme and API URL resolve.
  await act(async () => {})
  expect(screen.getByText('login')).toBeTruthy()
}

/** Orientation of every native screen mounted by the root stack. */
function orientaciones(): unknown[] {
  const pantallas = screen.UNSAFE_root.findAll((n) => typeof n.type === 'string' && 'stackPresentation' in n.props)
  expect(pantallas.length).toBeGreaterThan(0)
  return [...new Set(pantallas.map((n) => n.props.screenOrientation))]
}

afterEach(() => jest.restoreAllMocks())

describe('screen orientation', () => {
  it('keeps a phone in portrait', async () => {
    medir(360, 800)
    await arrancar()
    expect(orientaciones()).toEqual(['portrait_up'])
  })

  it('keeps portrait on a phone that reports landscape at startup', async () => {
    medir(915, 412)
    await arrancar()
    expect(orientaciones()).toEqual(['portrait_up'])
  })

  it('does not restrict a tablet, not even at the 600 dp limit', async () => {
    medir(960, 600)
    await arrancar()
    expect(orientaciones()).toEqual([undefined])
  })

  it('sets nothing on web', async () => {
    jest.replaceProperty(Platform, 'OS', 'web')
    medir(360, 800)
    await arrancar()
    expect(orientaciones()).toEqual([undefined])
  })

  it('decides once, so a later size change (rotation, keyboard, split screen) does not flip it', async () => {
    const medida = medir(360, 800)
    await arrancar()
    medida.mockReturnValue({ width: 1280, height: 800, scale: 1, fontScale: 1 })
    // A theme change re-renders the root layout.
    act(() => { useThemeStore.setState({ mode: 'dark' }) })
    expect(orientaciones()).toEqual(['portrait_up'])
  })
})
