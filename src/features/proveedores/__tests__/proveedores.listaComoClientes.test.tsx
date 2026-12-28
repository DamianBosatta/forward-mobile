import { radii } from '@/libs/theme'
import React from 'react'
import { ActivityIndicator, StyleSheet } from 'react-native'
import { screen, userEvent, within } from '@testing-library/react-native'
import ProveedoresScreen from '../../../../app/(tabs)/proveedores/index'
import { api } from '@/core/api/client'
import { clienteDeLista, conPermisos, pagina, renderConQuery } from '../../clientes/__testing__/ayuda'

const mockPush = jest.fn()
jest.mock('expo-router', () => ({
  useRouter: () => ({ push: mockPush, back: jest.fn(), replace: jest.fn() }),
  useNavigation: () => ({ dispatch: jest.fn() }),
}))
jest.mock('expo-router/react-navigation', () => ({ DrawerActions: { openDrawer: jest.fn() }, useNavigation: () => ({ dispatch: jest.fn() }) }))
jest.mock('@/core/api/client', () => ({ api: { get: jest.fn() }, API_URL: '' }))
jest.mock('@/libs/useResponsive', () => ({ useResponsive: () => ({ width: 390, isLarge: false, isTablet: false }) }))

/** S9: la lista de proveedores con el mismo estilo que la de Clientes (propuesta "Clientes como venta", frames 1 a 4). */
const get = api.get as jest.Mock
const estilo = (el: { props: { style?: unknown } }) => StyleSheet.flatten(el.props.style as never) as Record<string, unknown>
const proveedor = (extra = {}) =>
  clienteDeLista({ id: 'p1', razonSocial: 'Insumos del Sur SA', cuit: '30-70999888-5', tipo: 'Proveedor', direccion: '', nombreFantasia: null, nombreContacto: null, saldoAmount: 710430, ...extra })

beforeEach(() => {
  jest.clearAllMocks()
  conPermisos([{ module: 'MOD_PROVEEDORES', canRead: true, canCreate: true }, { module: 'MOD_CC', canRead: true }, { module: 'MOD_COMPRAS', canRead: true, canCreate: true }])
  get.mockResolvedValue(pagina([proveedor()], 48))
})

it('cada fila lleva las iniciales de la razón social, como la de Clientes', async () => {
  renderConQuery(<ProveedoresScreen />)

  const fila = await screen.findByRole('button', { name: /^Insumos del Sur SA/ })
  expect(within(fila).getByText('ID')).toBeTruthy()
})

it('las filas van sueltas: cada una con su radio de tarjeta y sin separador', async () => {
  get.mockResolvedValue(pagina([proveedor(), proveedor({ id: 'p2', razonSocial: 'Limpieza Norte SRL' })], 2))
  renderConQuery(<ProveedoresScreen />)

  const primera = await screen.findByRole('button', { name: /^Insumos del Sur SA/ })
  const ultima = screen.getByRole('button', { name: /^Limpieza Norte SRL/ })
  expect(estilo(primera)).toMatchObject({ marginHorizontal: 16, borderRadius: radii.tarjetaPlana })
  expect(estilo(ultima)).toMatchObject({ borderRadius: radii.tarjetaPlana })
  expect(estilo(primera).borderBottomWidth ?? 0).toBe(0)
})

it('MC-13: "Nueva compra" es un botón redondeado con ícono y el texto "Comprar" (48 de alto) y no abre la ficha', async () => {
  renderConQuery(<ProveedoresScreen />)

  await screen.findByText('Insumos del Sur SA')
  const comprar = screen.getByLabelText('Nueva compra')
  expect(within(comprar).getByText('Comprar')).toBeTruthy()
  expect(estilo(comprar).minHeight).toBeGreaterThanOrEqual(48)
  expect(estilo(comprar).borderRadius).toBe(radii.botonRecto)
  await userEvent.press(comprar)
  expect(mockPush).toHaveBeenCalledWith('/(tabs)/compras/nueva')
  expect(mockPush).not.toHaveBeenCalledWith(expect.objectContaining({ pathname: '/(tabs)/proveedores/[id]' }))
})

it('MC-7: "Faltan datos de compra" va en su chip y el saldo en su propio renglón, a la izquierda', async () => {
  get.mockResolvedValue(pagina([proveedor({ requiereCompletar: true })], 1))
  renderConQuery(<ProveedoresScreen />)

  const fila = await screen.findByRole('button', { name: /^Insumos del Sur SA/ })
  expect(within(fila).getByText('Faltan datos de compra')).toBeTruthy()
  expect(within(within(fila).getByTestId('chips-proveedor')).queryByText('Le debemos')).toBeNull()
  const saldo = within(fila).getByTestId('saldo-proveedor')
  expect(within(saldo).getByText('Le debemos')).toBeTruthy()
  expect(within(saldo).getByText('$ 710.430,00')).toBeTruthy()
  expect(estilo(saldo).marginLeft).toBeUndefined()
})

it('"N de M proveedores" va en una tarjeta', async () => {
  renderConQuery(<ProveedoresScreen />)

  const resumen = await screen.findByTestId('pie-proveedores')
  expect(within(resumen).getByText('1 de 48 proveedores')).toBeTruthy()
  expect(estilo(resumen)).toMatchObject({ marginHorizontal: 16, borderRadius: 16 })
})

it('el buscador es el grande de Clientes (52 de alto)', async () => {
  renderConQuery(<ProveedoresScreen />)
  await screen.findByText('Insumos del Sur SA')

  expect(estilo(screen.getByTestId('buscador-cartera'))).toMatchObject({ height: 52 })
})

it('mientras carga se ven esqueletos de fila, no la ruedita', async () => {
  get.mockImplementation(() => new Promise(() => {}))
  renderConQuery(<ProveedoresScreen />)

  expect((await screen.findAllByTestId('esqueleto-fila')).length).toBeGreaterThan(0)
  expect(screen.UNSAFE_queryAllByType(ActivityIndicator)).toHaveLength(0)
})
