import React from 'react'
import { act, fireEvent, screen, userEvent, waitFor, within } from '@testing-library/react-native'
import { FlashList } from '@shopify/flash-list'
import ProveedoresScreen from '../../../../app/(tabs)/proveedores/index'
import { api } from '@/core/api/client'
import { olvidarFiltros, useFiltrosStore } from '@/core/hooks/useFiltroPersistente'
import { conTema, TEMAS } from '@/core/ui/fw/__testing__/tema'
import { clienteDeLista, conPermisos, pagina, renderConQuery } from '../../clientes/__testing__/ayuda'

jest.mock('expo-router', () => ({
  useRouter: () => ({ push: jest.fn(), back: jest.fn(), replace: jest.fn() }),
  useNavigation: () => ({ dispatch: jest.fn() }),
}))
jest.mock('expo-router/react-navigation', () => ({ DrawerActions: { openDrawer: jest.fn() }, useNavigation: () => ({ dispatch: jest.fn() }) }))
jest.mock('@/core/api/client', () => ({ api: { get: jest.fn() }, API_URL: '' }))

const mockAncho = jest.fn(() => 390)
jest.mock('@/libs/useResponsive', () => ({
  useResponsive: () => ({ width: mockAncho(), isLarge: mockAncho() >= 600, isTablet: mockAncho() >= 600 }),
}))

const DEBO = 'A los que les debo'
const ORDEN = 'Mayor deuda primero'
const get = api.get as jest.Mock
const urls = () => get.mock.calls.map(([url]) => String(url)).filter(u => u.startsWith('/api/v1/socios-comerciales?'))
const proveedor = clienteDeLista({ id: 'p1', razonSocial: 'Insumos del Sur SA', tipo: 'Proveedor', direccion: '', nombreFantasia: null, nombreContacto: null, saldoAmount: 710430 })

let saldoTotal: number | null
let haySegunda = false
let filtradaVacia = false

beforeEach(() => {
  jest.clearAllMocks()
  olvidarFiltros()
  mockAncho.mockReturnValue(390)
  saldoTotal = 900000
  haySegunda = false
  filtradaVacia = false
  conPermisos([{ module: 'MOD_PROVEEDORES', canRead: true }, { module: 'MOD_CC', canRead: true }])
  get.mockImplementation(async (url: string) => {
    if (url.includes('pageNumber=2')) return { ...pagina([], 2), page: 2, saldoTotal: null }
    if (filtradaVacia && url.includes('conDeuda=true')) return { ...pagina([], 0), saldoTotal: null }
    return { ...pagina([proveedor], 2), hasNextPage: haySegunda, saldoTotal }
  })
})

describe.each(TEMAS)('proveedores por saldo (%s)', tema => {
  beforeEach(() => conTema(tema))

  it.each([390, 1024])('ofrece las dos opciones (ancho %p)', async ancho => {
    mockAncho.mockReturnValue(ancho)
    renderConQuery(<ProveedoresScreen />)

    expect(await screen.findByRole('button', { name: DEBO })).toBeTruthy()
    expect(screen.getByRole('button', { name: ORDEN })).toBeTruthy()
  })
})

it('el chip del orden va primero, como en Clientes', async () => {
  renderConQuery(<ProveedoresScreen />)
  await screen.findByRole('button', { name: ORDEN })
  const fila = screen.getByLabelText('Filtros de proveedores')

  expect(within(fila).getAllByRole('button').map(b => b.props.accessibilityLabel)).toEqual([ORDEN, DEBO])
})

it('sin tocar nada el pedido es el de siempre', async () => {
  renderConQuery(<ProveedoresScreen />)
  await screen.findByRole('button', { name: DEBO })

  expect(urls()).toHaveLength(1)
  expect(urls()[0]).not.toMatch(/conDeuda|OrdenarPor|Desc/)
})

it('"A los que les debo" lo filtra el servidor', async () => {
  renderConQuery(<ProveedoresScreen />)
  await userEvent.press(await screen.findByRole('button', { name: DEBO }))

  await waitFor(() => expect(urls().some(u => u.includes('tipo=2') && u.includes('conDeuda=true'))).toBe(true))
  expect(screen.getByRole('button', { name: DEBO }).props.accessibilityState).toEqual({ selected: true })
})

it('"Mayor deuda primero" lo ordena el servidor', async () => {
  renderConQuery(<ProveedoresScreen />)
  await userEvent.press(await screen.findByRole('button', { name: ORDEN }))

  await waitFor(() => expect(urls().some(u => u.includes('OrdenarPor=Saldo') && u.includes('Desc=true'))).toBe(true))
})

it('con la lista filtrada vacía la opción sigue, para poder sacarla', async () => {
  filtradaVacia = true
  renderConQuery(<ProveedoresScreen />)
  await userEvent.press(await screen.findByRole('button', { name: DEBO }))

  expect(await screen.findByText('No le debés a ningún proveedor.')).toBeTruthy()
  expect(screen.getByRole('button', { name: DEBO })).toBeTruthy()
})

it('la búsqueda no esconde las opciones ni pierde el filtro', async () => {
  renderConQuery(<ProveedoresScreen />)
  await userEvent.press(await screen.findByRole('button', { name: DEBO }))
  fireEvent.changeText(screen.getByLabelText('Buscar proveedor'), 'Sur')

  await waitFor(() => expect(urls().some(u => u.includes('searchTerm=Sur') && u.includes('conDeuda=true'))).toBe(true))
  expect(screen.getByRole('button', { name: DEBO })).toBeTruthy()
})

it.each(['el servidor no da el total', 'falta MOD_CC:Read'])('si %s no se ofrece ni se aplica lo guardado', async caso => {
  if (caso === 'falta MOD_CC:Read') conPermisos([{ module: 'MOD_PROVEEDORES', canRead: true }])
  else saldoTotal = null
  useFiltrosStore.getState().poner('proveedores.conDeuda', true)
  useFiltrosStore.getState().poner('proveedores.porSaldo', true)
  renderConQuery(<ProveedoresScreen />)
  await screen.findByText('Insumos del Sur SA')

  expect(screen.queryByRole('button', { name: DEBO })).toBeNull()
  expect(screen.queryByRole('button', { name: ORDEN })).toBeNull()
  expect(urls().some(u => /conDeuda|OrdenarPor/.test(u))).toBe(false)
})

it('una elección guardada se aplica cuando el saldo se ve', async () => {
  useFiltrosStore.getState().poner('proveedores.conDeuda', true)
  renderConQuery(<ProveedoresScreen />)

  await waitFor(() => expect(urls().some(u => u.includes('conDeuda=true'))).toBe(true))
})

it('la segunda página mantiene filtro y orden', async () => {
  haySegunda = true
  renderConQuery(<ProveedoresScreen />)
  await userEvent.press(await screen.findByRole('button', { name: DEBO }))
  await userEvent.press(screen.getByRole('button', { name: ORDEN }))
  await waitFor(() => expect(urls().some(u => u.includes('conDeuda=true') && u.includes('OrdenarPor=Saldo'))).toBe(true))
  await screen.findByText('Insumos del Sur SA')

  act(() => { screen.UNSAFE_getByType(FlashList).props.onEndReached() })

  await waitFor(() => expect(urls().some(u => u.includes('pageNumber=2') && u.includes('conDeuda=true') && u.includes('OrdenarPor=Saldo'))).toBe(true))
  expect(screen.getByRole('button', { name: DEBO })).toBeTruthy()
})
