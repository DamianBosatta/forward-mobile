import React from 'react'
import { screen, waitFor } from '@testing-library/react-native'
import { PagarServicio } from '../components/PagarServicio'
import { api } from '@/core/api/client'
import { conPermisos, renderConQuery } from '@/features/clientes/__testing__/ayuda'

/**
 * Auditoría 11 (dueño: "Bloquear todo, como está"): pagar un servicio desde un banco le da 403 `SinPermiso` a quien
 * está limitado a su depósito. La pantalla no le ofrece los medios con cuenta de banco por defecto.
 */
jest.mock('@/core/ui/Toast', () => ({ useToast: () => ({ show: jest.fn() }) }))
jest.mock('@/core/api/client', () => ({
  ...jest.requireActual('@/core/api/client'),
  api: { get: jest.fn(), post: jest.fn() },
  API_URL: '',
}))

const get = api.get as jest.Mock
const ESPERA = { timeout: 5000 }
jest.setTimeout(15_000)

const cuenta = (id: string, nombre: string, extra: object = {}) =>
  ({ id, nombre, moneda: 'ARS', esPrincipal: false, esCuentaCajaEfectivo: false, esCuentaCarteraCheques: false, ...extra })
const CAJA = cuenta('cp-caja', 'Caja del depósito', { esCuentaCajaEfectivo: true })

function servidor(paraCobrar: unknown) {
  get.mockImplementation(async (url: string) => {
    if (url === '/api/v1/gastos/tipos-gasto') return [{ id: 'tg-luz', nombre: 'Luz', activo: true }]
    if (url === '/api/v1/gastos/medios-pago') return [
      { id: 'm-ef', nombre: 'Efectivo', requiereCaja: true, esCheque: false, activo: true },
      { id: 'm-tr', nombre: 'Transferencia', requiereCaja: false, esCheque: false, activo: true, cuentaPropiaDefaultId: 'gal' },
      { id: 'm-ch', nombre: 'Cheque', requiereCaja: false, esCheque: true, activo: true },
    ]
    if (url === '/api/v1/cuentas-corrientes/propias/para-cobrar') return paraCobrar
    throw new Error(`sin respuesta para ${url}`)
  })
}

beforeEach(() => {
  jest.clearAllMocks()
  conPermisos([{ module: 'MOD_PAGOS', canRead: true, canCreate: true }, { module: 'MOD_CC', canRead: true }, { module: 'CAP_VER_TESORERIA', canRead: true }])
})

describe('pagar un servicio: medios que ofrece', () => {
  it('a quien opera solo el efectivo de su depósito no le ofrece la transferencia con banco por defecto', async () => {
    servidor([CAJA])
    renderConQuery(<PagarServicio onListo={jest.fn()} />)
    await screen.findByRole('radio', { name: 'Luz' }, ESPERA)
    await waitFor(() => expect(get).toHaveBeenCalledWith('/api/v1/cuentas-corrientes/propias/para-cobrar', expect.anything()), ESPERA)
    await new Promise(r => setTimeout(r, 200))
    expect(screen.queryByRole('radio', { name: 'Transferencia' })).toBeNull()
  })

  it('quien opera un banco sigue viendo la transferencia', async () => {
    servidor([CAJA, cuenta('gal', 'Banco Galicia')])
    renderConQuery(<PagarServicio onListo={jest.fn()} />)
    expect(await screen.findByRole('radio', { name: 'Transferencia' }, ESPERA)).toBeTruthy()
  })

  it('con la lista de cuentas fallada no saca nada: decide el servidor', async () => {
    get.mockImplementation(async (url: string) => {
      if (url === '/api/v1/gastos/tipos-gasto') return [{ id: 'tg-luz', nombre: 'Luz', activo: true }]
      if (url === '/api/v1/gastos/medios-pago') return [{ id: 'm-tr', nombre: 'Transferencia', requiereCaja: false, esCheque: false, activo: true, cuentaPropiaDefaultId: 'gal' }]
      throw new Error('falló')
    })
    renderConQuery(<PagarServicio onListo={jest.fn()} />)
    expect(await screen.findByRole('radio', { name: 'Transferencia' }, ESPERA)).toBeTruthy()
  })
})
