import React from 'react'
import { fireEvent, screen, userEvent } from '@testing-library/react-native'
import CobroRoute from '@/app/(tabs)/cuentas/cobro'
import { RegistrarCobro } from '@/features/cuentas/components/RegistrarCobro'
import { api } from '@/core/api/client'
import { conPermisos, renderConQuery } from '@/features/clientes/__testing__/ayuda'
import { cajaActivaDe, estadoDeCuenta, fichaConCuentas, mov, paginaDeMovimientos } from '@/features/cuentas/__testing__/servidor'

/** Q101: la referencia del cobro tiene el tope del servidor (500) en el formulario y en los pasos. */
const TOPE_REFERENCIA = 500

jest.mock('expo-router', () => ({
  useRouter: () => ({ push: jest.fn(), back: jest.fn(), replace: jest.fn() }),
  useLocalSearchParams: () => ({ socioId: 'c1' }),
}))
jest.mock('@/core/api/client', () => ({
  ...jest.requireActual('@/core/api/client'),
  api: { get: jest.fn(), post: jest.fn(), postConSobre: jest.fn() },
  API_URL: '',
}))

const get = api.get as jest.Mock
const ESPERA = { timeout: 5000 }
jest.setTimeout(20_000)
const MEDIOS = [{ id: 'm-tr', nombre: 'Transferencia', requiereCaja: false, esCheque: false, activo: true }]

beforeEach(() => {
  jest.clearAllMocks()
  conPermisos([{ module: 'MOD_PAGOS', canRead: true, canCreate: true }])
  get.mockImplementation(async (url: string) => {
    if (url === '/api/v1/gastos/medios-pago') return MEDIOS
    if (url.startsWith('/api/v1/Cajas/activa')) return cajaActivaDe(url, 'Caja Central')
    if (url.endsWith('/estado-cuenta')) return estadoDeCuenta({ deudaVencida: 50000, tieneDeudaVencida: true })
    if (url.includes('/movimientos')) return paginaDeMovimientos([mov('m1', '2026-10-11T14:00:00Z', { haber: 50000, pagoId: 'p1' })])
    return fichaConCuentas()
  })
})

describe('tope de texto de la referencia del cobro', () => {
  it('RegistrarCobro: la referencia no pasa de 500 caracteres', async () => {
    renderConQuery(<RegistrarCobro socioId="c1" onVolver={jest.fn()} />)
    expect((await screen.findByLabelText('Referencia (opcional)', {}, ESPERA)).props.maxLength).toBe(TOPE_REFERENCIA)
  })

  it('CobroEnPasos: la referencia del paso 4 no pasa de 500 caracteres', async () => {
    renderConQuery(<CobroRoute />)
    await userEvent.press(await screen.findByRole('radio', { name: 'Todo lo vencido' }, ESPERA))
    await userEvent.press(await screen.findByRole('button', { name: 'Continuar a medios' }, ESPERA))
    await userEvent.press(await screen.findByRole('button', { name: 'Agregar un medio' }, ESPERA))
    await userEvent.press(await screen.findByRole('radio', { name: 'Transferencia' }, ESPERA))
    fireEvent.changeText(screen.getByLabelText('Monto'), '50.000')
    await userEvent.press(await screen.findByRole('button', { name: 'Agregar este medio' }, ESPERA))
    await userEvent.press(await screen.findByRole('button', { name: 'Continuar a confirmar' }, ESPERA))
    expect((await screen.findByLabelText('Referencia (opcional)', {}, ESPERA)).props.maxLength).toBe(TOPE_REFERENCIA)
  })
})
