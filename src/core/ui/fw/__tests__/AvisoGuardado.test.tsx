import React from 'react'
import { Modal, Text } from 'react-native'
import { act, render, screen } from '@testing-library/react-native'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { ponerSenalDebil } from '@/core/network/senalDebil'
import { themeColors, typeScale, useThemeStore } from '@/libs/theme'
import { OfflineBanner } from '../../OfflineBanner'
import { AvisoGuardado, BottomSheet, OtraVentana, TopBar, TwoPane } from '..'

let mockConectado = true
let mockRuta = '/inventario/stock'
jest.mock('@/core/utils/useNetworkStatus', () => ({ useNetworkStatus: () => ({ isConnected: mockConectado }) }))
jest.mock('expo-router', () => ({ usePathname: () => mockRuta }))

// 08:12 del 22-10 en Argentina.
const GUARDADO = Date.UTC(2026, 9, 22, 11, 12)
const ENTERO = 'Parece que no hay señal. Mostramos lo último que guardó el teléfono a las 08:12.'
const QUIETO = 'Guardado a las 08:12'

let qc: QueryClient
const pintar = (hijo: React.ReactElement) => render(<QueryClientProvider client={qc}><OfflineBanner>{hijo}</OfflineBanner></QueryClientProvider>)
const debil = (valor: boolean) => act(async () => { ponerSenalDebil(valor) })
const pantalla = (guardadoA: number | undefined = GUARDADO) => <><TopBar title="Stock" /><AvisoGuardado guardadoA={guardadoA} /></>
const elQuieto = () => { expect(screen.getByText(QUIETO)).toBeTruthy(); expect(screen.queryByText(ENTERO)).toBeNull() }
const elEntero = () => { expect(screen.getByText(ENTERO)).toBeTruthy(); expect(screen.queryByText(QUIETO)).toBeNull() }

beforeEach(() => {
  jest.useFakeTimers({ now: GUARDADO + 60_000 })
  qc = new QueryClient()
  mockConectado = true
  mockRuta = '/inventario/stock'
  useThemeStore.setState({ mode: 'light' })
})
afterEach(() => {
  act(() => ponerSenalDebil(false))
  qc.clear()
  jest.useRealTimers()
})

describe('AvisoGuardado: la marca de lo guardado', () => {
  it('sin el aviso global en pantalla es el aviso entero de siempre', () => {
    pintar(pantalla())
    elEntero()
  })

  it('con el aviso de señal débil en pantalla es un renglón quieto, y vuelve a ser entero cuando el global se va', async () => {
    pintar(pantalla())
    await debil(true)
    elQuieto()
    await debil(false)
    elEntero()
  })

  it.each(['light', 'dark'] as const)('el renglón va en el texto secundario del tema %s', async (modo) => {
    act(() => useThemeStore.setState({ mode: modo }))
    pintar(pantalla())
    await debil(true)
    expect(screen.getByText(QUIETO)).toHaveStyle({ fontSize: typeScale.secundario.fontSize, color: themeColors[modo].textSecondary })
  })

  it('con el aviso de sin conexión en pantalla también es un renglón', () => {
    mockConectado = false
    pintar(pantalla())
    elQuieto()
  })

  it.each(['/logistica/consola', '/ventas/nueva'])('sin red en %s el aviso global no sale: la marca queda entera', (ruta) => {
    mockConectado = false
    mockRuta = ruta
    pintar(pantalla())
    elEntero()
  })

  it('lo guardado otro día dice el día; sin hora no inventa ninguna', async () => {
    jest.setSystemTime(GUARDADO + 24 * 3_600_000)
    pintar(<><TopBar title="Stock" /><AvisoGuardado guardadoA={GUARDADO} /><AvisoGuardado guardadoA={undefined} /></>)
    expect(screen.getByText('Parece que no hay señal. Mostramos lo último que guardó el teléfono el 22 oct a las 08:12.')).toBeTruthy()
    await debil(true)
    expect(screen.getByText('Guardado el 22 oct a las 08:12')).toBeTruthy()
    expect(screen.getByText('Guardado en el teléfono')).toBeTruthy()
  })

  it('en el detalle de TwoPane el aviso global está arriba, en la barra de la pantalla: un renglón', async () => {
    pintar(<><TopBar title="Ventas" /><TwoPane list={<Text>lista</Text>} detail={pantalla()} /></>)
    elEntero()
    await debil(true)
    elQuieto()
  })

  it('una hoja es otra ventana y no tiene barra: la marca queda entera, con señal débil y sin red', async () => {
    const hoja = <><TopBar title="Stock" /><BottomSheet visible onClose={() => {}} accessibilityLabel="Detalle"><AvisoGuardado guardadoA={GUARDADO} /></BottomSheet></>
    pintar(hoja)
    await debil(true)
    elEntero()
    await debil(false)
    mockConectado = false
    screen.unmount()
    pintar(hoja)
    elEntero()
  })

  it('una pantalla completa con barra propia abierta desde una hoja sí muestra el global: un renglón', async () => {
    pintar(
      <BottomSheet visible onClose={() => {}} accessibilityLabel="Detalle">
        <Modal visible><OtraVentana conBarra>{pantalla()}</OtraVentana></Modal>
      </BottomSheet>,
    )
    await debil(true)
    elQuieto()
  })
})
