import React from 'react'
import { Linking } from 'react-native'
import { screen, userEvent, within } from '@testing-library/react-native'
import { FichaCliente } from '../components/FichaCliente'
import { api } from '@/core/api/client'
import { useAuthStore } from '@/core/auth/store/auth.store'
import { TEMAS, conTema } from '@/core/ui/fw/__testing__/tema'
import { clienteDeLista, conPermisos, pagina, renderConQuery } from '../__testing__/ayuda'

const mockPush = jest.fn()
jest.mock('expo-router', () => ({ useRouter: () => ({ push: mockPush, back: jest.fn() }) }))
jest.mock('@/core/api/client', () => ({ api: { get: jest.fn() }, API_URL: '' }))
const mockHoja = jest.fn()
jest.mock('../components/HojaEditarCliente', () => ({ HojaEditarCliente: (p: object) => { mockHoja(p); return null } }))

const get = api.get as jest.Mock
const detalle = (extra = {}) => ({ ...clienteDeLista(), condicionesDeCompraFaltantes: [], condicionPago: { tipo: 'Contado' }, topeCredito: 300000, ...extra })

function servidor(cliente: object) {
  get.mockImplementation(async (url: string) => {
    if (url.includes('/estado-cuenta')) return { socioComercialId: 'c1', razonSocial: 'x', saldoActual: 89400, saldoTst: 10000, saldoNormal: 79400, saldoAFavor: 0, movimientosPendientes: [] }
    if (url.includes('/movimientos')) return pagina([], 0)
    if (url.startsWith('/api/v1/Ventas')) return pagina([], 0)
    if (url.includes('/direcciones-entrega')) return []
    return cliente
  })
}

const pedidos = () => get.mock.calls.map(([u]) => String(u))
const abrir = async (solapa: string) => userEvent.press(await screen.findByRole('radio', { name: solapa }))
const acciones = async () => within(await screen.findByTestId('ficha-acciones'))
const ultimaHoja = () => mockHoja.mock.calls[mockHoja.mock.calls.length - 1][0]
const VENDEDOR = [{ module: 'MOD_CLIENTES', canRead: true }]
const EDITOR = [{ module: 'MOD_CLIENTES', canRead: true, canUpdate: true }]

beforeEach(() => {
  jest.clearAllMocks()
  jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined)
  conPermisos(VENDEDOR)
  servidor(detalle())
})

describe.each(TEMAS)('permisos de la ficha del cliente (%s)', (tema) => {
  beforeEach(() => conTema(tema))
  afterEach(() => conTema('light'))

  it('cliente de otro vendedor: dice que es de otro y no hay saldo', async () => {
    servidor(detalle({ puedeVerSaldo: false, puedeVerCuentaCorriente: false, puedeEditar: false, esPropio: false, deLaCasa: false, saldoAmount: 0 }))
    renderConQuery(<FichaCliente id="c1" />)

    expect(await screen.findByText('Cliente de otro vendedor')).toBeTruthy()
    expect(screen.queryByTestId('hero-saldo')).toBeNull()
    expect(screen.queryByText(/\$/)).toBeNull()
  })

  it('cliente de la casa visto por un vendedor: ve la deuda, sin Cuenta, sin desglose y sin pedir la cuenta', async () => {
    servidor(detalle({ puedeVerCuentaCorriente: false, puedeEditar: false, deLaCasa: true, saldoAmount: 74000 }))
    renderConQuery(<FichaCliente id="c1" />)

    const hero = within(await screen.findByTestId('hero-saldo'))
    expect(hero.getByText('Me debe')).toBeTruthy()
    expect(hero.getByText('$ 74.000,00')).toBeTruthy()
    expect(screen.getByText(/Cliente de la casa/)).toBeTruthy()
    expect(screen.queryByText('Cuenta TST')).toBeNull()
    expect(screen.queryByRole('radio', { name: 'Cuenta' })).toBeNull()
    expect(screen.queryByText('Últimos movimientos')).toBeNull()
    expect((await screen.findByRole('radio', { name: 'Compras' })).props.accessibilityState).toEqual(expect.objectContaining({ checked: true }))
    await abrir('Datos')
    await abrir('Compras')
    expect(pedidos().some(u => u.includes('estado-cuenta') || u.includes('/movimientos'))).toBe(false)
  })

  it('"Mandar estado de cuenta" abre la hoja del estado de cuenta', async () => {
    useAuthStore.setState({ user: { id: 'u1', username: 'a', email: 'a@x.com', roles: ['Administrador'], permissions: VENDEDOR } as never })
    renderConQuery(<FichaCliente id="c1" />)

    await userEvent.press(await screen.findByRole('button', { name: 'Mandar estado de cuenta' }))
    expect(screen.getByLabelText('Período')).toBeTruthy()
  })

  it('con la cuenta visible arranca en Cuenta y pide los movimientos', async () => {
    renderConQuery(<FichaCliente id="c1" />)

    expect(await screen.findByText('Últimos movimientos')).toBeTruthy()
    expect((await screen.findByRole('radio', { name: 'Cuenta' })).props.accessibilityState).toEqual(expect.objectContaining({ checked: true }))
    await userEvent.press(screen.getByRole('button', { name: 'Ver todos' }))
    expect(mockPush).toHaveBeenCalledWith({ pathname: '/(tabs)/cuentas/[id]', params: { id: 'c1' } })
  })

  it('sin permiso de cobro, Cobrar está deshabilitado y dice por qué', async () => {
    renderConQuery(<FichaCliente id="c1" />)

    const cobrar = await screen.findByRole('button', { name: 'Cobrar' })
    expect(cobrar.props.accessibilityState).toEqual(expect.objectContaining({ disabled: true }))
    expect(screen.getByText('No tenés permiso para cobrar')).toBeTruthy()
  })

  it('el Editar de arriba abre la hoja en "elegir"', async () => {
    conPermisos(EDITOR)
    renderConQuery(<FichaCliente id="c1" />)

    await userEvent.press((await acciones()).getByRole('button', { name: 'Editar' }))
    expect(ultimaHoja()).toEqual(expect.objectContaining({ id: 'c1', paso: 'elegir' }))
    expect(mockPush).not.toHaveBeenCalled()
  })

  it.each([
    ['bloque-contacto', 'contacto'],
    ['bloque-direccion', 'direccion'],
    ['bloque-fiscales', 'fiscales'],
    ['bloque-pago', 'pago'],
  ])('un administrador edita desde %s y la hoja abre en ese paso', async (bloque, paso) => {
    useAuthStore.setState({ user: { id: 'u1', username: 'a', email: 'a@x.com', roles: ['Administrador'], permissions: [...EDITOR, { module: 'CAP_AUTORIZAR_VENTA', canRead: true }] } as never })
    renderConQuery(<FichaCliente id="c1" />)
    await abrir('Datos')

    await userEvent.press(within(await screen.findByTestId(bloque)).getByRole('button', { name: 'Editar' }))
    expect(ultimaHoja()).toEqual(expect.objectContaining({ paso }))
  })

  it('lo bloqueado dice "Pedir cambio" en vez de Editar; contacto sigue con Editar', async () => {
    conPermisos(EDITOR)
    renderConQuery(<FichaCliente id="c1" />)
    await abrir('Datos')

    for (const bloque of ['bloque-direccion', 'bloque-fiscales']) {
      const b = within(await screen.findByTestId(bloque))
      expect(b.getByRole('button', { name: 'Pedir cambio' })).toBeTruthy()
      expect(b.queryByRole('button', { name: 'Editar' })).toBeNull()
    }
    expect(within(screen.getByTestId('bloque-contacto')).getByRole('button', { name: 'Editar' })).toBeTruthy()
    expect(within(screen.getByTestId('bloque-pago')).queryByRole('button', { name: 'Editar' })).toBeNull()
  })

  it('sin poder editarlo no hay ningún Editar ni Pedir cambio', async () => {
    conPermisos(EDITOR)
    servidor(detalle({ puedeEditar: false }))
    renderConQuery(<FichaCliente id="c1" />)
    await abrir('Datos')

    await screen.findByTestId('bloque-contacto')
    expect(screen.queryByRole('button', { name: 'Editar' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Pedir cambio' })).toBeNull()
  })
})
