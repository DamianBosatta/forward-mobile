// S11: the client file, its tabs and the client picker say "no signal" when the query is paused.
import React from 'react'
import { onlineManager } from '@tanstack/react-query'
import { act, screen, userEvent } from '@testing-library/react-native'
import { api } from '@/core/api/client'
import { FichaCliente } from '../components/FichaCliente'
import { LocalesDeEntrega } from '../components/LocalesDeEntrega'
import { SeleccionarClienteSheet } from '../components/SeleccionarClienteSheet'
import { clienteDeLista, conPermisos, pagina, renderConQuery } from '../__testing__/ayuda'

jest.mock('@/core/api/client', () => ({ api: { get: jest.fn() }, API_URL: '' }))
jest.mock('expo-router', () => ({ useRouter: () => ({ push: jest.fn(), back: jest.fn() }) }))
jest.mock('@/libs/useResponsive', () => ({ useResponsive: () => ({ width: 390, isTablet: false, isTabletLandscape: false, isLarge: false }) }))

const get = api.get as jest.Mock
const NO_HAY_SENAL = /no hay señal|sin conexión/i
afterEach(() => { act(() => onlineManager.setOnline(true)) })
const sinSenal = () => act(() => { onlineManager.setOnline(false) })

beforeEach(() => {
  jest.clearAllMocks()
  conPermisos([{ module: 'MOD_CLIENTES', canRead: true }, { module: 'MOD_VENTAS', canRead: true }])
  get.mockImplementation(async (url: string) => {
    if (url.startsWith('/api/v1/Ventas')) return pagina([], 0)
    return { ...clienteDeLista(), condicionesDeCompraFaltantes: [], condicionPago: { tipo: 'DiasDesdeEntrega', dias: 15 } }
  })
})

it('ficha: sin señal y sin nada guardado lo dice, con Reintentar', async () => {
  sinSenal()
  renderConQuery(<FichaCliente id="c1" />)
  expect(await screen.findByRole('header', { name: 'No se pudo abrir el cliente.' })).toBeTruthy()
  expect(screen.getByText(NO_HAY_SENAL)).toBeTruthy()
  expect(screen.getByRole('button', { name: 'Reintentar' })).toBeTruthy()
})

/** The network drops right after the file arrives, so what the tabs ask for was never saved. */
const seCortaAlAbrir = () =>
  get.mockImplementation(async () => {
    onlineManager.setOnline(false)
    return { ...clienteDeLista(), condicionesDeCompraFaltantes: [], condicionPago: { tipo: 'DiasDesdeEntrega', dias: 15 } }
  })

it('solapa Compras: sin señal no dice que no tiene ventas', async () => {
  seCortaAlAbrir()
  renderConQuery(<FichaCliente id="c1" />)
  await screen.findByRole('header', { name: 'Av. del Valle 89' })
  await userEvent.press(screen.getByRole('radio', { name: 'Compras' }))
  expect(await screen.findByText(NO_HAY_SENAL)).toBeTruthy()
  expect(screen.queryByText('Todavía no tiene ventas.')).toBeNull()
})

it('solapa Cuenta: sin señal lo dice', async () => {
  seCortaAlAbrir()
  renderConQuery(<FichaCliente id="c1" />)
  await screen.findByRole('header', { name: 'Av. del Valle 89' })
  await userEvent.press(screen.getByRole('radio', { name: 'Cuenta' }))
  expect((await screen.findAllByText(NO_HAY_SENAL)).length).toBeGreaterThan(0)
})

it('locales de entrega: sin señal no dice que no tiene locales', async () => {
  sinSenal()
  renderConQuery(<LocalesDeEntrega clienteId="c1" puedeAgregar={false} />)
  expect(await screen.findByText(NO_HAY_SENAL)).toBeTruthy()
  expect(screen.queryByText('Todavía no tiene locales cargados.')).toBeNull()
})

it('elegir cliente: sin señal lo dice, no una cartera vacía', async () => {
  sinSenal()
  renderConQuery(<SeleccionarClienteSheet visible onClose={jest.fn()} onSelect={jest.fn()} onNuevoCliente={jest.fn()} />)
  expect(await screen.findByRole('header', { name: 'No pudimos cargar la cartera' })).toBeTruthy()
  expect(screen.getByText(NO_HAY_SENAL)).toBeTruthy()
})
