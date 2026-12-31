import React from 'react'
import { StyleSheet } from 'react-native'
import { screen, userEvent } from '@testing-library/react-native'
import { FichaCliente } from '../components/FichaCliente'
import { api } from '@/core/api/client'
import { TEMAS, conTema } from '@/core/ui/fw/__testing__/tema'
import { clienteDeLista, conPermisos, pagina, renderConQuery } from '../__testing__/ayuda'

jest.mock('expo-router', () => ({ useRouter: () => ({ push: jest.fn(), back: jest.fn() }) }))
jest.mock('@/core/api/client', () => ({ api: { get: jest.fn() }, API_URL: '' }))
const mockAncho = jest.fn(() => 390)
jest.mock('@/libs/useResponsive', () => ({ useResponsive: () => ({ width: mockAncho(), isTablet: mockAncho() >= 600, isTabletLandscape: mockAncho() >= 900, isLarge: mockAncho() >= 600 }) }))

const get = api.get as jest.Mock

beforeEach(() => {
  jest.clearAllMocks()
  mockAncho.mockReturnValue(390)
  conPermisos([{ module: 'MOD_CLIENTES', canRead: true }])
  get.mockImplementation(async (url: string) => {
    if (url.includes('/estado-cuenta')) return { socioComercialId: 'c1', razonSocial: 'x', saldoActual: 0, saldoTst: 0, saldoNormal: 0, saldoAFavor: 0, movimientosPendientes: [] }
    if (url.includes('/movimientos') || url.startsWith('/api/v1/Ventas')) return pagina([], 0)
    if (url.includes('/direcciones-entrega')) return []
    return { ...clienteDeLista(), condicionesDeCompraFaltantes: [], condicionPago: { tipo: 'Contado' } }
  })
})

describe.each(TEMAS)('ancho de la ficha del cliente (%s)', (tema) => {
  beforeEach(() => conTema(tema))
  afterEach(() => conTema('light'))

  it('en tablet ancha Cuenta y Datos van lado a lado, sin solapas, con Compras debajo', async () => {
    mockAncho.mockReturnValue(1194)
    renderConQuery(<FichaCliente id="c1" />)

    expect(await screen.findByTestId('ficha-dos-columnas')).toBeTruthy()
    expect(await screen.findByText('Últimos movimientos')).toBeTruthy()
    expect(screen.getByTestId('bloque-contacto')).toBeTruthy()
    expect(await screen.findByText('Todavía no tiene ventas.')).toBeTruthy()
    expect(screen.queryByRole('radio', { name: 'Datos' })).toBeNull()
    expect(StyleSheet.flatten(screen.getByTestId('ficha-scroll').props.contentContainerStyle).maxWidth).toBeUndefined()
  })

  it('en tablet sin la cuenta no hay movimientos ni se piden', async () => {
    mockAncho.mockReturnValue(1194)
    get.mockImplementation(async (url: string) => {
      if (url.startsWith('/api/v1/Ventas')) return pagina([], 0)
      if (url.includes('/direcciones-entrega')) return []
      return { ...clienteDeLista(), puedeVerCuentaCorriente: false, condicionesDeCompraFaltantes: [], condicionPago: { tipo: 'Contado' } }
    })
    renderConQuery(<FichaCliente id="c1" />)

    expect(await screen.findByTestId('ficha-dos-columnas')).toBeTruthy()
    expect(await screen.findByText('Todavía no tiene ventas.')).toBeTruthy()
    expect(screen.queryByText('Últimos movimientos')).toBeNull()
    expect(get.mock.calls.some(([u]) => /estado-cuenta|\/movimientos/.test(String(u)))).toBe(false)
  })

  it.each([390, 800, 900, 1024])('si no le entran dos columnas (%i px, al lado de la lista) hay solapas y una sola columna', async (ancho) => {
    mockAncho.mockReturnValue(ancho)
    renderConQuery(<FichaCliente id="c1" />)

    await userEvent.press(await screen.findByRole('radio', { name: 'Datos' }))
    expect(screen.queryByTestId('ficha-dos-columnas')).toBeNull()
    expect(screen.queryByText('Últimos movimientos')).toBeNull()
  })

  it('sola en la pantalla, con 900 px, le entran las dos columnas', async () => {
    mockAncho.mockReturnValue(900)
    renderConQuery(<FichaCliente id="c1" conBarra />)

    expect(await screen.findByTestId('ficha-dos-columnas')).toBeTruthy()
  })

  it('con saldo cero dice "Al día" sin importe', async () => {
    renderConQuery(<FichaCliente id="c1" />)

    const hero = await screen.findByTestId('hero-saldo')
    expect(hero).toBeTruthy()
    expect(screen.getByText('Al día')).toBeTruthy()
    expect(screen.queryByLabelText('Me debe $ 0,00')).toBeNull()
  })
})

it('con letra grande las acciones y los botones del pie bajan de renglón en vez de cortar palabras', async () => {
  conPermisos([{ module: 'MOD_CLIENTES', canRead: true }, { module: 'MOD_VENTAS', canRead: true, canCreate: true }, { module: 'MOD_CC', canRead: true }])
  renderConQuery(<FichaCliente id="c1" />)

  expect(StyleSheet.flatten((await screen.findByTestId('ficha-acciones')).props.style).flexWrap).toBe('wrap')
  expect(StyleSheet.flatten((await screen.findByTestId('ficha-pie-botones')).props.style).flexWrap).toBe('wrap')
})
