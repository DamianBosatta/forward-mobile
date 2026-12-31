import React from 'react'
import { Linking } from 'react-native'
import { screen, userEvent } from '@testing-library/react-native'
import { FichaProveedor } from '../components/FichaProveedor'
import { api } from '@/core/api/client'
import { useAuthStore } from '@/core/auth/store/auth.store'
import { TEMAS, conTema } from '@/core/ui/fw/__testing__/tema'
import { clienteDeLista, conPermisos, pagina, renderConQuery } from '../../clientes/__testing__/ayuda'
import { estadoDeCuenta, movSocio, paginaDeMovimientosSocio } from '../../cuentas/__testing__/servidor'

const mockPush = jest.fn()
jest.mock('expo-router', () => ({ useRouter: () => ({ push: mockPush, back: jest.fn() }) }))
jest.mock('@/core/api/client', () => ({ api: { get: jest.fn() }, API_URL: '' }))
jest.mock('../components/HojaEditarProveedor', () => ({
  HojaEditarProveedor: ({ paso }: { paso: string | null }) => {
    const { Text } = require('react-native')
    return paso ? <Text>{`hoja:${paso}`}</Text> : null
  },
}))

const get = api.get as jest.Mock
const detalle = (extra = {}) => ({
  ...clienteDeLista({ id: 'p1', razonSocial: 'Insumos del Sur SA', cuit: '30-70999888-5', tipo: 'Proveedor', direccion: 'Ruta 2 km 40', nombreFantasia: null, nombreContacto: 'Marta', saldoAmount: 482300, saldoTstAmount: 182300, saldoNormalAmount: 300000 }),
  localidad: 'Batán',
  condicionesDeCompraFaltantes: [],
  condicionPago: { tipo: 'DiasDesdeFactura', dias: 30 },
  cuentaId: 'cTst',
  cuentaNormalId: 'cNor',
  ...extra,
})

function servidor(socio: object) {
  get.mockImplementation(async (url: string) => {
    if (url.startsWith('/api/v1/Compras')) return pagina([], 0)
    if (url.includes('/movimientos')) return paginaDeMovimientosSocio([movSocio('m1', '2026-10-15T12:00:00Z', { debe: 5000, referencia: 'Compra C-01783' })])
    if (url.includes('/estado-cuenta')) return estadoDeCuenta()
    return socio
  })
}
const pedidosDeCuenta = () => get.mock.calls.map(([u]) => String(u)).filter(u => u.includes('cuentas-corrientes'))

const VER = [{ module: 'MOD_PROVEEDORES', canRead: true, canUpdate: true }, { module: 'MOD_CC', canRead: true }]
const PAGA = [...VER, { module: 'MOD_PAGOS', canRead: true, canCreate: true }]
const datos = async () => userEvent.press(await screen.findByRole('radio', { name: 'Datos' }))
const editarDe = (bloque: string) => screen.getAllByRole('button', { name: 'Editar' }).find(b => b.props.accessibilityHint === bloque)!

beforeEach(() => {
  jest.clearAllMocks()
  jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined)
  conPermisos(PAGA)
  servidor(detalle())
})

describe.each(TEMAS)('forma aprobada (%s)', (tema) => {
  beforeEach(() => conTema(tema))
  afterEach(() => conTema('light'))

  it('barra "Proveedor", título grande, segunda línea, condición de pago y la palabra del saldo con las dos cuentas', async () => {
    renderConQuery(<FichaProveedor id="p1" conBarra />)

    expect(await screen.findByRole('header', { name: 'Insumos del Sur SA' })).toBeTruthy()
    expect(screen.getByText('Proveedor')).toBeTruthy()
    expect(screen.getByText('Ruta 2 km 40, Batán')).toBeTruthy()
    expect(screen.getByText('Contacto: Marta · Se le paga a 30 días de factura')).toBeTruthy()
    expect(screen.getByLabelText('Le debo $ 482.300,00')).toBeTruthy()
    expect(screen.getByLabelText('Cuenta TST: $ 182.300,00')).toBeTruthy()
    expect(screen.getByLabelText('Cuenta Normal (con factura): $ 300.000,00')).toBeTruthy()
  })
})

it('en cero dice "Al día" sin importe', async () => {
  servidor(detalle({ saldoAmount: 0, saldoTstAmount: 0, saldoNormalAmount: 0 }))
  renderConQuery(<FichaProveedor id="p1" />)

  expect(await screen.findByLabelText('Al día')).toBeTruthy()
})

it('con deuda en una cuenta y plata a favor en la otra dice las dos, como la lista', async () => {
  servidor(detalle({ saldoAmount: 0, saldoTstAmount: 50000, saldoNormalAmount: -50000 }))
  renderConQuery(<FichaProveedor id="p1" />)

  expect(await screen.findByLabelText('Le debo $\u00a050.000,00. Me debe $\u00a050.000,00')).toBeTruthy()
  expect(screen.getByText('Me debe $\u00a050.000,00')).toBeTruthy()
  expect(screen.queryByText('Al día')).toBeNull()
})

it('Cuenta es la primera solapa: últimos movimientos, "Ver todos" a su cuenta y el estado de cuenta', async () => {
  renderConQuery(<FichaProveedor id="p1" />)

  expect(await screen.findByText('Compra C-01783')).toBeTruthy()
  expect(screen.getByRole('radio', { name: 'Cuenta' })).toBeTruthy()
  expect(screen.getByRole('button', { name: 'Mandar estado de cuenta' })).toBeTruthy()
  await userEvent.press(screen.getByRole('button', { name: 'Ver todos' }))
  expect(mockPush).toHaveBeenCalledWith({ pathname: '/(tabs)/cuentas/[id]', params: { id: 'p1' } })
})

it('S7: sin puedeVerCuentaCorriente no hay solapa Cuenta, arranca en Compras y no se pide nada de la cuenta', async () => {
  servidor(detalle({ puedeVerCuentaCorriente: false }))
  renderConQuery(<FichaProveedor id="p1" />)

  expect(await screen.findByText('Todavía no se le compró nada.')).toBeTruthy()
  expect(screen.queryByRole('radio', { name: 'Cuenta' })).toBeNull()
  expect(screen.queryByRole('button', { name: 'Mandar estado de cuenta' })).toBeNull()
  expect(screen.getByLabelText('Le debo $ 482.300,00')).toBeTruthy()
  expect(pedidosDeCuenta()).toEqual([])
})

it('S7: sin MOD_CC:read no hay saldo, aunque el servidor lo mande', async () => {
  conPermisos([{ module: 'MOD_PROVEEDORES', canRead: true, canUpdate: true }])
  renderConQuery(<FichaProveedor id="p1" />)

  await screen.findByRole('header', { name: 'Insumos del Sur SA' })
  expect(screen.queryByTestId('hero-saldo')).toBeNull()
})

it('S7: sin saldo visible no hay hero ni desglose', async () => {
  servidor(detalle({ puedeVerSaldo: false, puedeVerCuentaCorriente: false }))
  renderConQuery(<FichaProveedor id="p1" />)

  await screen.findByRole('header', { name: 'Insumos del Sur SA' })
  expect(screen.queryByTestId('hero-saldo')).toBeNull()
  expect(screen.queryByText('Cuenta TST')).toBeNull()
  expect(pedidosDeCuenta()).toEqual([])
})

it('S4: "Pagar" abre la pantalla de pagar con este proveedor', async () => {
  renderConQuery(<FichaProveedor id="p1" />)

  await userEvent.press(await screen.findByRole('button', { name: 'Pagar' }))
  expect(mockPush).toHaveBeenCalledWith({ pathname: '/(tabs)/tesoreria/pagos/pagar', params: { socioId: 'p1' } })
})

it('S4: sin permiso para registrar pagos no hay "Pagar"', async () => {
  conPermisos([...VER, { module: 'MOD_PAGOS', canRead: true }])
  renderConQuery(<FichaProveedor id="p1" />)

  await screen.findByRole('header', { name: 'Insumos del Sur SA' })
  expect(screen.queryByRole('button', { name: 'Pagar' })).toBeNull()
})

it('el "Editar" de arriba abre la hoja para elegir qué editar', async () => {
  renderConQuery(<FichaProveedor id="p1" />)

  await userEvent.press(await screen.findByRole('button', { name: 'Editar' }))
  expect(screen.getByText('hoja:elegir')).toBeTruthy()
})

it.each([
  ['Contacto', 'contacto'],
  ['Condición de pago', 'pago'],
])('el "Editar" del bloque %s abre la hoja en ese paso', async (bloque, paso) => {
  renderConQuery(<FichaProveedor id="p1" />)
  await datos()

  await userEvent.press(editarDe(bloque))
  expect(screen.getByText(`hoja:${paso}`)).toBeTruthy()
})

it('un administrador edita Dirección y Datos fiscales en su paso', async () => {
  useAuthStore.setState({ user: { id: 'u1', username: 'x', email: 'x@x.com', roles: ['Administrador'], permissions: PAGA } as never })
  renderConQuery(<FichaProveedor id="p1" />)
  await datos()

  await userEvent.press(editarDe('Dirección'))
  expect(screen.getByText('hoja:direccion')).toBeTruthy()
  await userEvent.press(editarDe('Datos fiscales'))
  expect(screen.getByText('hoja:fiscales')).toBeTruthy()
  expect(screen.queryByRole('button', { name: 'Pedir cambio' })).toBeNull()
})

it('sin ser administrador, Dirección cargada y Datos fiscales muestran "Pedir cambio"', async () => {
  renderConQuery(<FichaProveedor id="p1" />)
  await datos()

  expect(screen.getAllByRole('button', { name: 'Pedir cambio' }).map(b => b.props.accessibilityHint)).toEqual(['Dirección', 'Datos fiscales'])
})

it('sin ser administrador, una dirección sin cargar se puede editar', async () => {
  servidor(detalle({ direccion: '' }))
  renderConQuery(<FichaProveedor id="p1" />)
  await datos()

  await userEvent.press(editarDe('Dirección'))
  expect(screen.getByText('hoja:direccion')).toBeTruthy()
})

it('sin permiso de editar no hay "Editar" ni "Pedir cambio"', async () => {
  conPermisos([{ module: 'MOD_PROVEEDORES', canRead: true }])
  renderConQuery(<FichaProveedor id="p1" />)
  await datos()

  expect(screen.queryByRole('button', { name: 'Editar' })).toBeNull()
  expect(screen.queryByRole('button', { name: 'Pedir cambio' })).toBeNull()
})

it('el aviso de que faltan datos de compra lleva al paso de la condición de pago', async () => {
  servidor(detalle({ condicionPago: undefined, condicionesDeCompraFaltantes: ['condicionPago'] }))
  renderConQuery(<FichaProveedor id="p1" />)

  await userEvent.press(await screen.findByRole('button', { name: /Faltan datos de compra/ }))
  expect(screen.getByText('hoja:pago')).toBeTruthy()
})
