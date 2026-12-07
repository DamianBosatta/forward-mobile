import React from 'react'
import { screen, userEvent } from '@testing-library/react-native'
import CobroRoute from '@/app/(tabs)/cuentas/cobro'
import { RegistrarCobro } from '../components/RegistrarCobro'
import { api } from '@/core/api/client'
import { clienteDeLista, conPermisos, pagina, renderConQuery } from '@/features/clientes/__testing__/ayuda'
import { cajaActivaDe, estadoDeCuenta, fichaConCuentas, mov, paginaDeMovimientos } from '../__testing__/servidor'

/**
 * Auditoría 11 (dueño: "Bloquear todo, como está"; "Misma regla que el banco"): quien está limitado a su depósito
 * no registra cobros contra un banco, una tarjeta ni la cartera de cheques (el servidor da 403 `SinPermiso`).
 * Entonces el cobro no se los ofrece. Se decide por la lista de cuentas que el usuario opera (`propias/para-cobrar`).
 */
let mockParams: Record<string, string | undefined> = {}
jest.mock('expo-router', () => ({
  useRouter: () => ({ push: jest.fn(), back: jest.fn(), replace: jest.fn() }),
  useLocalSearchParams: () => mockParams,
}))
jest.mock('@/core/api/client', () => ({
  ...jest.requireActual('@/core/api/client'),
  api: { get: jest.fn(), post: jest.fn(), postConSobre: jest.fn() },
  API_URL: '',
}))

const get = api.get as jest.Mock
const ESPERA = { timeout: 5000 }
jest.setTimeout(20_000)

const MEDIOS = [
  { id: 'm-ef', nombre: 'Efectivo', requiereCaja: true, esCheque: false, activo: true },
  { id: 'm-tr', nombre: 'Transferencia', requiereCaja: false, esCheque: false, activo: true, cuentaPropiaDefaultId: 'cp-galicia' },
  { id: 'm-ch', nombre: 'Cheque', requiereCaja: false, esCheque: true, activo: true },
  { id: 'm-tj', nombre: 'Tarjeta', requiereCaja: false, esCheque: false, activo: true, comisionPorcentaje: 3, diasAcreditacion: 2 },
]
const cuenta = (id: string, nombre: string, extra: object = {}) =>
  ({ id, nombre, moneda: 'ARS', esPrincipal: false, esCuentaCajaEfectivo: false, esCuentaCarteraCheques: false, ...extra })
const CAJA = cuenta('cp-caja', 'Caja del depósito', { esCuentaCajaEfectivo: true })
/** Lo que recibe quien está limitado a su depósito: solo el efectivo de su depósito. */
const DE_DEPOSITO = [CAJA]
/** Lo que recibe quien ve todos los depósitos. */
const DE_VER_TODOS = [CAJA, cuenta('cp-galicia', 'Galicia'), cuenta('cp-cartera', 'Cheques en cartera', { esCuentaCarteraCheques: true })]

function servidor(paraCobrar: unknown) {
  get.mockImplementation(async (url: string) => {
    if (url === '/api/v1/gastos/medios-pago') return MEDIOS
    if (url === '/api/v1/cuentas-corrientes/propias/para-cobrar') { if (paraCobrar instanceof Error) throw paraCobrar; return paraCobrar }
    if (url.startsWith('/api/v1/Cajas/activa')) return cajaActivaDe(url, 'Caja Central')
    if (url.endsWith('/estado-cuenta')) return estadoDeCuenta()
    if (url.includes('/movimientos')) return paginaDeMovimientos([mov('m1', '2026-10-11T14:00:00Z', { haber: 50000, pagoId: 'p1' })])
    if (url.startsWith('/api/v1/socios-comerciales?')) return { ...pagina([clienteDeLista()], 1), saldoTotal: 186420 }
    if (url.startsWith('/api/v1/deudas/socios/c1/pendientes')) return []
    return fichaConCuentas()
  })
}

const hay = (n: string) => screen.queryByRole('radio', { name: n }) !== null
const pedida = () => get.mock.calls.some(([u]) => u === '/api/v1/cuentas-corrientes/propias/para-cobrar')

beforeEach(() => {
  jest.clearAllMocks()
  mockParams = { socioId: 'c1' }
  conPermisos([{ module: 'MOD_PAGOS', canRead: true, canCreate: true }])
})

describe('cobro (formulario): medios que ofrece', () => {
  it('a quien opera solo el efectivo de su depósito no le ofrece transferencia (banco por defecto) ni cheque; sí efectivo y tarjeta', async () => {
    servidor(DE_DEPOSITO)
    renderConQuery(<RegistrarCobro socioId="c1" onVolver={jest.fn()} />)
    expect(await screen.findByRole('radio', { name: 'Efectivo' }, ESPERA)).toBeTruthy()
    await screen.findByRole('radio', { name: 'Tarjeta' }, ESPERA)
    await new Promise(r => setTimeout(r, 100))
    expect(pedida()).toBe(true)
    expect(hay('Transferencia')).toBe(false)
    expect(hay('Cheque')).toBe(false)
  })

  it('quien ve todos los depósitos (opera un banco) sigue viendo todos los medios', async () => {
    servidor(DE_VER_TODOS)
    renderConQuery(<RegistrarCobro socioId="c1" onVolver={jest.fn()} />)
    expect(await screen.findByRole('radio', { name: 'Transferencia' }, ESPERA)).toBeTruthy()
    expect(hay('Efectivo')).toBe(true)
    expect(hay('Cheque')).toBe(true)
    expect(hay('Tarjeta')).toBe(true)
  })

  it('con la lista de cuentas fallada no saca nada: decide el servidor', async () => {
    servidor(new Error('falló'))
    renderConQuery(<RegistrarCobro socioId="c1" onVolver={jest.fn()} />)
    expect(await screen.findByRole('radio', { name: 'Transferencia' }, ESPERA)).toBeTruthy()
    expect(hay('Cheque')).toBe(true)
  })

  it('los medios que se combinan con el primero siguen la misma regla', async () => {
    servidor(DE_DEPOSITO)
    renderConQuery(<RegistrarCobro socioId="c1" onVolver={jest.fn()} />)
    await userEvent.press(await screen.findByRole('button', { name: 'Otro medio' }, ESPERA))
    expect(await screen.findAllByRole('radio', { name: 'Tarjeta' }, ESPERA)).toHaveLength(2)
    expect(screen.queryAllByRole('radio', { name: 'Transferencia' })).toHaveLength(0)
    expect(screen.queryAllByRole('radio', { name: 'Cheque' })).toHaveLength(0)
  })
})

describe('cobro en pasos: medios que ofrece', () => {
  const abrirMedio = async () => {
    await userEvent.press(await screen.findByRole('button', { name: 'Continuar a medios' }, ESPERA))
    await userEvent.press(await screen.findByRole('button', { name: 'Agregar un medio' }, ESPERA))
  }

  it('a quien opera solo el efectivo de su depósito no le ofrece transferencia ni cheque; el efectivo queda', async () => {
    servidor(DE_DEPOSITO)
    renderConQuery(<CobroRoute />)
    await abrirMedio()
    expect(await screen.findByRole('radio', { name: 'Efectivo' }, ESPERA)).toBeTruthy()
    await screen.findByRole('radio', { name: 'Tarjeta' }, ESPERA)
    expect(hay('Transferencia')).toBe(false)
    expect(hay('Cheque')).toBe(false)
  })

  it('quien ve todos los depósitos sigue viendo transferencia y cheque', async () => {
    servidor(DE_VER_TODOS)
    renderConQuery(<CobroRoute />)
    await abrirMedio()
    expect(await screen.findByRole('radio', { name: 'Transferencia' }, ESPERA)).toBeTruthy()
    expect(hay('Cheque')).toBe(true)
    expect(hay('Efectivo')).toBe(true)
  })
})
