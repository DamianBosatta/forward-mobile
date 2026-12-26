// Dirección C en el calendario: sin lima, "hoy" con la marca de elegido y, en tablet, el selector fijo arriba del scroll.
import React from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { StyleSheet } from 'react-native'
import { render, screen, userEvent, within } from '@testing-library/react-native'
import { CalendarioScreen } from '../CalendarioScreen'
import { fondoElegido, themeColors, useThemeStore } from '@/libs/theme'
import { storage } from '@/core/utils/storage'

let mockTablet = false
jest.mock('@/libs/useResponsive', () => ({
  useResponsive: () => ({ width: mockTablet ? 1194 : 390, isTablet: mockTablet, isTabletLandscape: mockTablet }),
}))
jest.mock('@/core/api/client', () => ({
  API_URL: 'http://api.test',
  api: { get: (url: string) => Promise.resolve(String(url).includes('/Calendario') ? [] : { items: [], noLeidas: 0, hayMas: false }), post: jest.fn() },
}))
jest.mock('expo-router', () => ({ useRouter: () => ({ push: jest.fn() }) }))
jest.mock('expo-router/react-navigation', () => ({
  useNavigation: () => ({ dispatch: jest.fn() }),
  DrawerActions: { openDrawer: jest.fn() },
  useFocusEffect: (cb: () => void) => require('react').useEffect(cb, []),
}))

beforeEach(() => {
  storage.clearAll()
  mockTablet = false
  jest.spyOn(Date, 'now').mockReturnValue(Date.parse('2026-10-22T15:00:00Z'))
})
afterEach(() => jest.restoreAllMocks())

const pintar = () => render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><CalendarioScreen /></QueryClientProvider>)
const plano = (nodo: { props: { style?: unknown } }) => StyleSheet.flatten(nodo.props.style as never) as Record<string, unknown>
/** El primer ancestro (o el nodo) cuyo estilo declara `clave`. */
const estiloCon = (nodo: any, clave: string) => {
  let actual = nodo
  while (actual && !(clave in (StyleSheet.flatten(actual.props?.style) ?? {}))) actual = actual.parent
  return plano(actual)
}

describe.each(['light', 'dark'] as const)('calendario en dirección C (%s)', (modo) => {
  const c = themeColors[modo]
  beforeEach(() => useThemeStore.setState({ mode: modo }))

  it('"Hoy" es un botón neutro con borde, no una selección', async () => {
    pintar()
    const hoy = await screen.findByRole('button', { name: 'Hoy' })
    expect(plano(hoy)).toMatchObject({ borderWidth: 1, borderColor: c.borderStrong, backgroundColor: c.surface })
    expect(plano(within(hoy).getByText('Hoy')).color).toBe(c.text)
  })

  it('el día de hoy lleva la marca de elegido en la semana', async () => {
    pintar()
    const dia = await screen.findByTestId('dia-2026-10-22')
    const texto = within(dia).getByText('Hoy')
    expect(plano(texto).color).toBe(c.brandInk)
    expect(estiloCon(texto.parent, 'backgroundColor')).toMatchObject(fondoElegido(c, true))
  })

  it('el día de hoy lleva la marca de elegido en el mes', async () => {
    pintar()
    await userEvent.press(await screen.findByRole('radio', { name: 'Mes' }))
    const numero = within(await screen.findByTestId('celda-2026-10-22')).getByText('22')
    expect(plano(numero).color).toBe(c.brandInk)
    expect(estiloCon(numero.parent, 'backgroundColor')).toMatchObject(fondoElegido(c, true))
  })

  it('el tipo elegido de un evento nuevo usa la misma marca, y los demás conservan su borde', async () => {
    pintar()
    await userEvent.press(await screen.findByRole('button', { name: 'Nuevo evento' }))
    const tipos = within(screen.getByLabelText('Tipo de evento')).getAllByRole('radio')
    const elegido = tipos.find((t) => t.props.accessibilityState.checked)!
    const otro = tipos.find((t) => !t.props.accessibilityState.checked)!
    expect(plano(elegido)).toMatchObject(fondoElegido(c, true))
    expect(plano(otro)).toMatchObject({ ...fondoElegido(c, false, c.surface), borderColor: c.borderStrong })
  })
})

describe('selector del calendario', () => {
  it('en tablet queda fijo: la vista y el período están fuera del scroll; filtros y días, adentro', async () => {
    mockTablet = true
    pintar()
    await screen.findByTestId('dia-2026-10-22')
    const scroll = within(screen.getByTestId('calendario'))
    expect(scroll.queryByRole('radio', { name: 'Semana' })).toBeNull()
    expect(scroll.queryByRole('button', { name: 'Anterior' })).toBeNull()
    expect(screen.getByRole('radio', { name: 'Semana' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Anterior' })).toBeTruthy()
    expect(scroll.getByLabelText('Leyenda de estados')).toBeTruthy()
  })

  it('en teléfono todo sigue dentro del scroll', async () => {
    pintar()
    await screen.findByTestId('dia-2026-10-22')
    const scroll = within(screen.getByTestId('calendario'))
    expect(scroll.getByRole('radio', { name: 'Semana' })).toBeTruthy()
    expect(scroll.getByRole('button', { name: 'Anterior' })).toBeTruthy()
  })
})
