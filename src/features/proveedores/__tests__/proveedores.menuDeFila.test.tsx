import React from 'react'
import { screen, userEvent, waitFor, within } from '@testing-library/react-native'
import ProveedoresScreen from '../../../../app/(tabs)/proveedores/index'
import { api } from '@/core/api/client'
import { avisar } from '@/core/avisos/avisar'
import { clienteDeLista, conPermisos, pagina, renderConQuery } from '../../clientes/__testing__/ayuda'

const mockPush = jest.fn()
jest.mock('expo-router', () => ({
  useRouter: () => ({ push: mockPush, back: jest.fn(), replace: jest.fn() }),
  useNavigation: () => ({ dispatch: jest.fn() }),
}))
jest.mock('expo-router/react-navigation', () => ({ DrawerActions: { openDrawer: jest.fn() }, useNavigation: () => ({ dispatch: jest.fn() }) }))
jest.mock('@/core/api/client', () => ({ api: { get: jest.fn() }, API_URL: '' }))
jest.mock('@/core/avisos/avisar', () => ({ avisar: jest.fn() }))
const mockAncho = jest.fn(() => 390)
jest.mock('@/libs/useResponsive', () => ({
  useResponsive: () => ({ width: mockAncho(), isLarge: mockAncho() >= 600, isTablet: mockAncho() >= 600, isTabletLandscape: mockAncho() >= 900 }),
}))
jest.mock('@/features/proveedores/components/HojaEditarProveedor', () => {
  const { Text } = jest.requireActual('react-native')
  return { HojaEditarProveedor: ({ id, paso }: { id: string; paso: string | null }) => (paso ? <Text>{`hoja ${id} ${paso}`}</Text> : null) }
})

const get = api.get as jest.Mock
const proveedor = (extra = {}) =>
  clienteDeLista({ id: 'p1', razonSocial: 'Insumos del Sur SA', tipo: 'Proveedor', direccion: 'Mitre 330', localidad: 'Necochea', nombreFantasia: null, nombreContacto: null, saldoAmount: 710430, ...extra })
const TODO = [
  { module: 'MOD_PROVEEDORES', canRead: true, canUpdate: true },
  { module: 'MOD_CC', canRead: true },
  { module: 'MOD_COMPRAS', canRead: true, canCreate: true },
  { module: 'MOD_PAGOS', canRead: true, canCreate: true },
]

beforeEach(() => {
  jest.clearAllMocks()
  mockAncho.mockReturnValue(390)
  conPermisos(TODO)
  get.mockResolvedValue(pagina([proveedor()], 1))
})

/** `formatImporte` separa el signo con un espacio duro. */
const conEspacioComun = (t: string) => t.replace(/\u00a0/g, ' ')
const abrirMenu = async () => userEvent.press(await screen.findByRole('button', { name: 'Más acciones de Insumos del Sur SA' }))
const elegir = async (nombre: RegExp) => userEvent.press(await screen.findByRole('button', { name: nombre }))

it('la fila dice dirección y localidad, "Le debo" y el importe', async () => {
  renderConQuery(<ProveedoresScreen />)
  const fila = await screen.findByRole('button', { name: /^Insumos del Sur SA/ })
  expect(within(fila).getByText('Mitre 330, Necochea')).toBeTruthy()
  expect(within(fila).getByText('Le debo')).toBeTruthy()
  expect(within(fila).getByText('$ 710.430,00')).toBeTruthy()
})

it.each([
  ['se compensan', { saldoAmount: 0, saldoTstAmount: 50000, saldoNormalAmount: -50000 }, '$ 50.000,00', '$ 50.000,00'],
  ['no se compensan', { saldoAmount: -20000, saldoTstAmount: -50000, saldoNormalAmount: 30000 }, '$ 30.000,00', '$ 50.000,00'],
])('con deuda en una cuenta y plata a favor en la otra (%s) dice las dos', async (_caso, saldos, debo, meDebe) => {
  get.mockResolvedValue(pagina([proveedor(saldos)], 1))
  renderConQuery(<ProveedoresScreen />)
  const fila = await screen.findByRole('button', { name: /^Insumos del Sur SA/ })

  expect(within(fila).queryByText('Al día')).toBeNull()
  expect(within(fila).getAllByText(/^(Le debo|Me debe)$/).map(n => n.props.children)).toEqual(['Le debo', 'Me debe'])
  expect(within(fila).getAllByText(/^\$ /).map(n => conEspacioComun(n.props.children))).toEqual([debo, meDebe])
  expect(conEspacioComun(fila.props.accessibilityLabel)).toContain(`Le debo ${debo}, Me debe ${meDebe}`)

  await abrirMenu()
  const cuenta = await screen.findByRole('button', { name: /^Ver la cuenta/ })
  expect(conEspacioComun(cuenta.props.accessibilityLabel)).toBe(`Ver la cuenta, Le debo ${debo}, Me debe ${meDebe}`)
  expect(conEspacioComun(within(cuenta).getByText(/^Le debo/).props.children)).toBe(`Le debo ${debo}\nMe debe ${meDebe}`)
  // El detalle largo se parte antes de achicar el nombre de la acción.
  expect(within(cuenta).getByText('Ver la cuenta')).toHaveStyle({ flexGrow: 1, flexShrink: 0 })
})

it.each([
  ['las dos cuentas deben', { saldoAmount: 80000, saldoTstAmount: 50000, saldoNormalAmount: 30000 }, 'Le debo', '$ 80.000,00'],
  ['las dos a favor', { saldoAmount: -80000, saldoTstAmount: -50000, saldoNormalAmount: -30000 }, 'Me debe', '$ 80.000,00'],
  ['una sola cuenta con saldo', { saldoAmount: 50000, saldoTstAmount: 50000, saldoNormalAmount: 0 }, 'Le debo', '$ 50.000,00'],
])('un solo renglón de saldo cuando %s', async (_caso, saldos, palabra, monto) => {
  get.mockResolvedValue(pagina([proveedor(saldos)], 1))
  renderConQuery(<ProveedoresScreen />)
  const fila = await screen.findByRole('button', { name: /^Insumos del Sur SA/ })

  expect(within(fila).getAllByText(/^(Le debo|Me debe)$/).map(n => n.props.children)).toEqual([palabra])
  expect(within(fila).getByText(monto)).toBeTruthy()
})

it('sin permiso de cuentas no dice ninguno de los dos saldos', async () => {
  conPermisos(TODO.filter(p => p.module !== 'MOD_CC'))
  get.mockResolvedValue(pagina([proveedor({ saldoAmount: 0, saldoTstAmount: 50000, saldoNormalAmount: -50000 })], 1))
  renderConQuery(<ProveedoresScreen />)
  await screen.findByRole('button', { name: /^Insumos del Sur SA/ })

  expect(screen.queryByText(/Le debo|Me debe|50\.000/)).toBeNull()
})

it.each([
  ['', 'Sin dirección ni teléfono'],
  ['2235550142', 'Sin dirección'],
])('sin dirección ni localidad y teléfono "%s" dice "%s"', async (telefono, texto) => {
  get.mockResolvedValue(pagina([proveedor({ direccion: '', localidad: null, telefono })], 1))
  renderConQuery(<ProveedoresScreen />)
  expect(await screen.findByText(texto)).toBeTruthy()
})

it.each([
  [/^Ver la cuenta/, { pathname: '/(tabs)/cuentas/[id]', params: { id: 'p1' } }],
  [/^Nueva compra$/, { pathname: '/(tabs)/compras/nueva', params: { proveedor: 'p1' } }],
  [/^Pagar$/, { pathname: '/(tabs)/tesoreria/pagos/pagar', params: { socioId: 'p1' } }],
])('%s navega a su pantalla', async (nombre, destino) => {
  renderConQuery(<ProveedoresScreen />)
  await abrirMenu()
  await elegir(nombre)
  await waitFor(() => expect(mockPush).toHaveBeenCalledWith(destino))
})

it('sin permisos no ofrece cuenta, editar, comprar ni pagar', async () => {
  conPermisos([{ module: 'MOD_PROVEEDORES', canRead: true }])
  get.mockResolvedValue(pagina([proveedor({ puedeVerCuentaCorriente: false })], 1))
  renderConQuery(<ProveedoresScreen />)
  await abrirMenu()
  expect(await screen.findByRole('button', { name: /^Cómo llegar$/ })).toBeTruthy()
  for (const nombre of [/^Ver la cuenta/, /^Editar$/, /^Nueva compra$/, /^Pagar$/]) expect(screen.queryByRole('button', { name: nombre })).toBeNull()
})

it('"Editar" abre la hoja de ese proveedor en "¿qué querés cambiar?"', async () => {
  renderConQuery(<ProveedoresScreen />)
  await abrirMenu()
  await elegir(/^Editar$/)
  expect(await screen.findByText('hoja p1 elegir')).toBeTruthy()
})

it.each([
  [true, 'contacto'],
  [false, null],
])('sin teléfono (puede editar: %p) abre Contacto o avisa', async (puedeEditar, paso) => {
  get.mockResolvedValue(pagina([proveedor({ telefono: '', puedeEditar })], 1))
  renderConQuery(<ProveedoresScreen />)
  await userEvent.press(await screen.findByRole('button', { name: 'WhatsApp a Insumos del Sur SA, sin teléfono' }))
  if (paso) expect(await screen.findByText(`hoja p1 ${paso}`)).toBeTruthy()
  else expect(avisar).toHaveBeenCalledWith('Sin teléfono', 'Este proveedor no tiene teléfono cargado.')
})

it('en tablet la primera ficha se abre sola', async () => {
  mockAncho.mockReturnValue(1100)
  get.mockImplementation((url: string) => (url.includes('socios-comerciales?') ? Promise.resolve(pagina([proveedor()], 1)) : new Promise(() => {})))
  renderConQuery(<ProveedoresScreen />)
  expect(await screen.findByRole('button', { name: /^Insumos del Sur SA/, selected: true })).toBeTruthy()
  expect(screen.queryByText('Elegí un proveedor para ver su ficha.')).toBeNull()
})

it.each([
  ['sin MOD_CC', TODO.filter(p => p.module !== 'MOD_CC'), true],
  ['el servidor no lo deja ver', TODO, false],
])('sin saldo a la vista (%s), ni la fila ni "Ver la cuenta" lo dicen', async (_caso, permisos, puedeVerSaldo) => {
  conPermisos(permisos)
  get.mockResolvedValue(pagina([proveedor({ puedeVerSaldo })], 1))
  renderConQuery(<ProveedoresScreen />)
  await abrirMenu()
  expect(await screen.findByRole('button', { name: /^Ver la cuenta$/ })).toBeTruthy()
  expect(screen.queryByText(/710\.430/)).toBeNull()
})
