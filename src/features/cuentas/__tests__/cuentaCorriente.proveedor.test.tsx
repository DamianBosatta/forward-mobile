import React from 'react'
import { screen, userEvent } from '@testing-library/react-native'
import { CuentaCorrienteCliente, AVISO_CADA_COBRO } from '../components/CuentaCorrienteCliente'
import { api } from '@/core/api/client'
import { TEMAS, conTema } from '@/core/ui/fw/__testing__/tema'
import { conPermisos, renderConQuery } from '../../clientes/__testing__/ayuda'
import { estadoDeCuenta, fichaConCuentas, movSocio, paginaDeMovimientosSocio } from '../__testing__/servidor'

const mockPush = jest.fn()
jest.mock('expo-router', () => ({ useRouter: () => ({ push: mockPush, back: jest.fn() }) }))
jest.mock('@/core/api/client', () => ({ api: { get: jest.fn() }, API_URL: '' }))
let mockAncho = 390
jest.mock('@/libs/useResponsive', () => ({ useResponsive: () => ({ width: mockAncho, isTablet: mockAncho >= 600, isTabletLandscape: mockAncho >= 900 }) }))

const get = api.get as jest.Mock
const proveedor = (extra: object = {}) => fichaConCuentas({ id: 'p1', tipo: 'Proveedor', razonSocial: 'Insumos del Sur SA', topeCredito: null, ...extra })

function servidor(socio: object, saldo = 482300) {
  get.mockImplementation(async (url: string) => {
    if (url.includes('/estado-cuenta')) return estadoDeCuenta({ socioComercialId: 'p1', saldoActual: saldo, saldoTst: saldo, saldoNormal: 0 })
    if (url.includes('/movimientos')) {
      return paginaDeMovimientosSocio([
        movSocio('m1', '2026-10-15T12:00:00Z', { debe: 5000 }),
        movSocio('m2', '2026-10-16T12:00:00Z', { tipo: 'Pago', haber: 2000 }),
      ])
    }
    return socio
  })
}

const PERMISOS = [{ module: 'MOD_CC', canRead: true }, { module: 'MOD_PAGOS', canRead: true, canCreate: true }]

beforeEach(() => {
  jest.clearAllMocks()
  mockAncho = 390
  conPermisos(PERMISOS)
  servidor(proveedor())
})

describe.each(TEMAS)('cuenta de un proveedor (%s)', (tema) => {
  beforeEach(() => conTema(tema))
  afterEach(() => conTema('light'))

  it('dice "Le debo", titula con la razón social y habla de pagos, no de cobros', async () => {
    renderConQuery(<CuentaCorrienteCliente socioId="p1" />)

    expect(await screen.findByLabelText('Le debo $ 482.300,00')).toBeTruthy()
    expect(screen.getByRole('header', { name: 'Insumos del Sur SA' })).toBeTruthy()
    expect(await screen.findByText('Pago $ 2.000,00')).toBeTruthy()
    expect(screen.getByText('Deuda $ 5.000,00')).toBeTruthy()
    expect(screen.queryByText(/Cobro \$/)).toBeNull()
    expect(screen.queryByText(AVISO_CADA_COBRO)).toBeNull()
    expect(screen.queryByText('Tope de crédito')).toBeNull()
    expect(screen.queryByRole('button', { name: 'Cobrar' })).toBeNull()
  })
})

it('con saldo negativo dice "Me debe", con el importe en positivo', async () => {
  servidor(proveedor(), -1200)
  renderConQuery(<CuentaCorrienteCliente socioId="p1" />)

  expect(await screen.findByLabelText('Me debe $ 1.200,00')).toBeTruthy()
})

it.each([390, 1194])('"Pagar" abre la pantalla de pagar y nunca el cobro del panel (ancho %i)', async (ancho) => {
  mockAncho = ancho
  const onRegistrarCobro = jest.fn()
  renderConQuery(<CuentaCorrienteCliente socioId="p1" onRegistrarCobro={onRegistrarCobro} />)

  await userEvent.press(await screen.findByRole('button', { name: 'Pagar' }))
  expect(mockPush).toHaveBeenCalledWith({ pathname: '/(tabs)/tesoreria/pagos/pagar', params: { socioId: 'p1' } })
  expect(onRegistrarCobro).not.toHaveBeenCalled()
})

it('sin permiso para registrar pagos no hay "Pagar"', async () => {
  conPermisos([{ module: 'MOD_CC', canRead: true }])
  renderConQuery(<CuentaCorrienteCliente socioId="p1" />)

  await screen.findByLabelText('Le debo $ 482.300,00')
  expect(screen.queryByRole('button', { name: 'Pagar' })).toBeNull()
})

it('sin acceso a la cuenta lo dice del proveedor y no la pide', async () => {
  servidor(proveedor({ puedeVerCuentaCorriente: false }))
  renderConQuery(<CuentaCorrienteCliente socioId="p1" />)

  expect(await screen.findByText('No tenés acceso a la cuenta corriente de este proveedor.')).toBeTruthy()
  expect(get.mock.calls.filter(([u]) => String(u).includes('cuentas-corrientes'))).toEqual([])
})
