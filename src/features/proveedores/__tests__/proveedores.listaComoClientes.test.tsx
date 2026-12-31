import { radii } from '@/libs/theme'
import React from 'react'
import { ActivityIndicator, StyleSheet } from 'react-native'
import { screen, userEvent, waitFor, within } from '@testing-library/react-native'
import ProveedoresScreen from '../../../../app/(tabs)/proveedores/index'
import { ProveedorCard } from '@/features/proveedores/components/ProveedorCard'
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

it('la fila no lleva iniciales, como la de Clientes', async () => {
  renderConQuery(<ProveedoresScreen />)

  const fila = await screen.findByRole('button', { name: /^Insumos del Sur SA/ })
  expect(within(fila).queryByText('ID')).toBeNull()
})

it('las filas van planas, como las de Clientes', async () => {
  get.mockResolvedValue(pagina([proveedor(), proveedor({ id: 'p2', razonSocial: 'Limpieza Norte SRL' })], 2))
  renderConQuery(<ProveedoresScreen />)

  const primera = await screen.findByRole('button', { name: /^Insumos del Sur SA/ })
  const ultima = screen.getByRole('button', { name: /^Limpieza Norte SRL/ })
  for (const fila of [primera, ultima]) {
    expect(estilo(fila).borderRadius).toBeUndefined()
    expect(estilo(fila).marginHorizontal).toBeUndefined()
  }
})

it('MC-13: "Nueva compra" va en el menú de los tres puntos y no abre la ficha', async () => {
  renderConQuery(<ProveedoresScreen />)

  await screen.findByText('Insumos del Sur SA')
  expect(screen.queryByText('Comprar')).toBeNull()
  await userEvent.press(screen.getByRole('button', { name: 'Más acciones de Insumos del Sur SA' }))
  await userEvent.press(await screen.findByRole('button', { name: /^Nueva compra/ }))
  await waitFor(() => expect(mockPush).toHaveBeenCalledWith({ pathname: '/(tabs)/compras/nueva', params: { proveedor: 'p1' } }))
  expect(mockPush).not.toHaveBeenCalledWith(expect.objectContaining({ pathname: '/(tabs)/proveedores/[id]' }))
})

it('MC-7: "Faltan datos de compra" va en su chip, aparte del saldo en palabras', async () => {
  get.mockResolvedValue(pagina([proveedor({ requiereCompletar: true })], 1))
  renderConQuery(<ProveedoresScreen />)

  const fila = await screen.findByRole('button', { name: /^Insumos del Sur SA/ })
  const chips = within(fila).getByTestId('chips-proveedor')
  expect(within(chips).getByText('Faltan datos de compra')).toBeTruthy()
  expect(within(chips).queryByText('Le debo')).toBeNull()
  expect(within(fila).getByText('Le debo')).toBeTruthy()
  expect(within(fila).getByText('$ 710.430,00')).toBeTruthy()
})

it('la cantidad de proveedores va en una tarjeta', async () => {
  renderConQuery(<ProveedoresScreen />)

  const resumen = await screen.findByTestId('pie-proveedores')
  expect(within(resumen).getByText('48 proveedores')).toBeTruthy()
  expect(estilo(resumen)).toMatchObject({ marginHorizontal: 16, borderRadius: radii.tarjetaGrande })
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

it('la tarjeta de arriba dice cuánto les debo en total, con el dato del servidor', async () => {
  get.mockResolvedValue({ ...pagina([proveedor()], 48), saldoTotal: 622050 })
  renderConQuery(<ProveedoresScreen />)

  const resumen = await screen.findByTestId('pie-proveedores')
  expect(within(resumen).getByText('Les debo en total')).toBeTruthy()
  expect(within(resumen).getByText('$ 622.050,00')).toBeTruthy()
})

it('sin permiso de cuentas corrientes no se muestra el total aunque llegue', async () => {
  conPermisos([{ module: 'MOD_PROVEEDORES', canRead: true }])
  get.mockResolvedValue({ ...pagina([proveedor()], 48), saldoTotal: 622050 })
  renderConQuery(<ProveedoresScreen />)

  const resumen = await screen.findByTestId('pie-proveedores')
  expect(within(resumen).getByText('48 proveedores')).toBeTruthy()
  expect(within(resumen).queryByText('Les debo en total')).toBeNull()
  expect(within(resumen).queryByText('$ 622.050,00')).toBeNull()
})

it('al elegir a quién pagar (Cuentas) la fila sigue diciendo "Le debemos"', () => {
  renderConQuery(<ProveedorCard proveedor={proveedor()} onPress={() => {}} />)
  expect(screen.getByText('Le debemos')).toBeTruthy()
  expect(screen.queryByText('Le debo')).toBeNull()
})

it('al elegir a quién pagar, con una cuenta en deuda y la otra a favor se ven las dos y no "Al día"', () => {
  renderConQuery(<ProveedorCard proveedor={proveedor({ saldoAmount: 0, saldoTstAmount: -50000, saldoNormalAmount: 50000 })} onPress={() => {}} />)
  const [deuda, aFavor] = screen.getAllByTestId('saldo-proveedor')
  expect(within(deuda).getByText('Le debemos')).toBeTruthy()
  expect(within(aFavor).getByText('A favor')).toBeTruthy()
  expect(screen.getAllByText('$\u00A050.000,00')).toHaveLength(2)
  expect(screen.queryByText('Al día')).toBeNull()
  expect(screen.getByRole('button', { name: /Le debemos \$\s50\.000,00, A favor \$\s50\.000,00$/ })).toBeTruthy()
})
