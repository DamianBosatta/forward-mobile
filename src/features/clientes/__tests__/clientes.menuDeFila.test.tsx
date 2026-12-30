import React from 'react'
import { Linking } from 'react-native'
import { screen, userEvent, within, waitFor } from '@testing-library/react-native'
import ClientesScreen from '../../../../app/(tabs)/socios/index'
import { api } from '@/core/api/client'
import { avisar } from '@/core/avisos/avisar'
import { clienteDeLista, conPermisos, pagina, renderConQuery } from '../__testing__/ayuda'

const mockPush = jest.fn()
jest.mock('@/core/ui/fw/useMenuLeading', () => ({ useMenuLeading: () => undefined }))
jest.mock('expo-router', () => ({
  useRouter: () => ({ push: mockPush, back: jest.fn(), replace: jest.fn() }),
  useNavigation: () => ({ dispatch: jest.fn() }),
  useLocalSearchParams: () => ({}),
}))
jest.mock('expo-router/react-navigation', () => ({ DrawerActions: { openDrawer: jest.fn() } }))
jest.mock('@/core/api/client', () => ({ api: { get: jest.fn() }, API_URL: '' }))
jest.mock('@/core/avisos/avisar', () => ({ avisar: jest.fn() }))
const mockAncho = jest.fn(() => 390)
jest.mock('@/libs/useResponsive', () => ({
  useResponsive: () => ({ width: mockAncho(), isLarge: mockAncho() >= 600, isTablet: mockAncho() >= 600, isTabletLandscape: mockAncho() >= 900 }),
}))
jest.mock('@/features/clientes/components/HojaEditarCliente', () => {
  const { Text } = jest.requireActual('react-native')
  return { HojaEditarCliente: ({ id, paso }: { id: string; paso: string | null }) => (paso ? <Text>{`hoja ${id} ${paso}`}</Text> : null) }
})

const get = api.get as jest.Mock
const TODO = [
  { module: 'MOD_CLIENTES', canRead: true, canUpdate: true },
  { module: 'MOD_VENTAS', canRead: true, canCreate: true },
  { module: 'MOD_PAGOS', canRead: true, canCreate: true },
]

beforeEach(() => {
  jest.clearAllMocks()
  mockAncho.mockReturnValue(390)
  jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined)
  conPermisos(TODO)
  get.mockResolvedValue(pagina([clienteDeLista()], 1))
})

const abrirMenu = async () => userEvent.press(await screen.findByRole('button', { name: 'Más acciones de Chela · Kiosco Chela' }))
const elegir = async (nombre: RegExp) => userEvent.press(await screen.findByRole('button', { name: nombre }))

it('con todos los permisos ofrece las seis acciones', async () => {
  renderConQuery(<ClientesScreen />)
  await abrirMenu()
  for (const nombre of [/^Llamar, /, /^Cómo llegar$/, /^Ver la cuenta, Me debe \$ 186\.420,00$/, /^Editar$/, /^Nueva venta$/, /^Cobrar$/]) {
    expect(await screen.findByRole('button', { name: nombre })).toBeTruthy()
  }
})

it('sin permisos y sin poder ver la cuenta quedan solo Llamar y Cómo llegar', async () => {
  conPermisos([{ module: 'MOD_CLIENTES', canRead: true }])
  get.mockResolvedValue(pagina([clienteDeLista({ puedeVerCuentaCorriente: false })], 1))
  renderConQuery(<ClientesScreen />)
  await abrirMenu()
  expect(await screen.findByRole('button', { name: /^Cómo llegar$/ })).toBeTruthy()
  for (const nombre of [/^Ver la cuenta/, /^Editar$/, /^Nueva venta$/, /^Cobrar$/]) expect(screen.queryByRole('button', { name: nombre })).toBeNull()
})

it.each([
  [/^Ver la cuenta/, { pathname: '/(tabs)/cuentas/[id]', params: { id: 'c1' } }],
  [/^Nueva venta$/, '/(tabs)/ventas/nueva?clienteId=c1'],
  [/^Cobrar$/, { pathname: '/(tabs)/cuentas/cobro', params: { socioId: 'c1' } }],
])('%s navega a su pantalla', async (nombre, destino) => {
  renderConQuery(<ClientesScreen />)
  await abrirMenu()
  await elegir(nombre)
  await waitFor(() => expect(mockPush).toHaveBeenCalledWith(destino))
})

it('"Editar" abre la hoja de ese cliente en "¿qué querés cambiar?"', async () => {
  renderConQuery(<ClientesScreen />)
  await abrirMenu()
  await elegir(/^Editar$/)
  expect(await screen.findByText('hoja c1 elegir')).toBeTruthy()
})

it('sin teléfono y con permiso de editar, WhatsApp abre la hoja de Contacto', async () => {
  get.mockResolvedValue(pagina([clienteDeLista({ telefono: '' })], 1))
  renderConQuery(<ClientesScreen />)
  await userEvent.press(await screen.findByRole('button', { name: 'WhatsApp a Chela · Kiosco Chela, sin teléfono' }))
  expect(await screen.findByText('hoja c1 contacto')).toBeTruthy()
  expect(avisar).not.toHaveBeenCalled()
})

it('sin teléfono y sin permiso de editar, lo dice con el aviso de la app', async () => {
  get.mockResolvedValue(pagina([clienteDeLista({ telefono: '', puedeEditar: false })], 1))
  renderConQuery(<ClientesScreen />)
  await userEvent.press(await screen.findByRole('button', { name: 'WhatsApp a Chela · Kiosco Chela, sin teléfono' }))
  expect(avisar).toHaveBeenCalledWith('Sin teléfono', 'Este cliente no tiene teléfono cargado.')
  expect(screen.queryByText(/^hoja /)).toBeNull()
})

it('el vendedor se dice en clientes de otros y no en los propios', async () => {
  get.mockResolvedValue(pagina([
    clienteDeLista({ vendedorResponsableNombre: 'Damián' }),
    clienteDeLista({ id: 'c2', direccion: 'Garay 1900', esPropio: false, puedeVerSaldo: false, saldoAmount: 0, vendedorResponsableNombre: 'Víctor' }),
  ], 2))
  renderConQuery(<ClientesScreen />)
  const ajena = await screen.findByRole('button', { name: /^Garay 1900/ })
  expect(within(ajena).getByText('Vende: Víctor')).toBeTruthy()
  expect(within(ajena).getByText('Cliente de otro vendedor')).toBeTruthy()
  expect(within(ajena).queryByText(/\$/)).toBeNull()
  expect(screen.queryByText('Vende: Damián')).toBeNull()
})

it('saldo a favor del cliente dice "Le debo" con el importe en positivo', async () => {
  get.mockResolvedValue(pagina([clienteDeLista({ saldoAmount: -500 })], 1))
  renderConQuery(<ClientesScreen />)
  const fila = await screen.findByRole('button', { name: /^Av\. del Valle 89/ })
  expect(within(fila).getByText('Le debo')).toBeTruthy()
  expect(within(fila).getByText('$ 500,00')).toBeTruthy()
})

it('en tablet la primera ficha se abre sola', async () => {
  mockAncho.mockReturnValue(1100)
  get.mockImplementation((url: string) => (url.includes('socios-comerciales?') ? Promise.resolve(pagina([clienteDeLista()], 1)) : new Promise(() => {})))
  renderConQuery(<ClientesScreen />)
  expect(await screen.findByRole('button', { name: /^Av\. del Valle 89/, selected: true })).toBeTruthy()
  expect(screen.queryByText('Elegí un cliente para ver su ficha.')).toBeNull()
})

it('cuando la fila no puede mostrar el saldo, "Ver la cuenta" tampoco lo dice', async () => {
  get.mockResolvedValue(pagina([clienteDeLista({ puedeVerSaldo: false })], 1))
  renderConQuery(<ClientesScreen />)
  await abrirMenu()
  expect(await screen.findByRole('button', { name: /^Ver la cuenta$/ })).toBeTruthy()
})
