import React from 'react'
import { screen, userEvent } from '@testing-library/react-native'
import PagarRoute from '@/app/(tabs)/tesoreria/pagos/pagar'
import { api } from '@/core/api/client'
import { clienteDeLista, conPermisos, pagina, renderConQuery } from '@/features/clientes/__testing__/ayuda'
import { cajaActivaDe } from '@/features/cuentas/__testing__/servidor'

/**
 * Auditoría 11 (dueño: "Bloquear todo, como está"; "Misma regla que el banco"): el pago a un proveedor tampoco ofrece
 * transferencia ni cheque a quien está limitado a su depósito: el servidor le da 403 `SinPermiso`.
 */
jest.mock('expo-router', () => ({
  useRouter: () => ({ push: jest.fn(), back: jest.fn(), replace: jest.fn() }),
  useLocalSearchParams: () => ({ socioId: 'p1' }),
}))
jest.mock('@/core/ui/fw/useMenuLeading', () => ({ useMenuLeading: () => undefined }))
jest.mock('@/libs/useResponsive', () => ({ useResponsive: () => ({ width: 390, isTablet: false, isTabletLandscape: false }) }))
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
]
const PROVEEDOR = clienteDeLista({ id: 'p1', razonSocial: 'Molinos SA', tipo: 'Proveedor', nombreFantasia: '', direccion: 'Ruta 8 km 40', displayName: 'Molinos SA' })
const cuenta = (id: string, nombre: string, extra: object = {}) =>
  ({ id, nombre, moneda: 'ARS', esPrincipal: false, esCuentaCajaEfectivo: false, esCuentaCarteraCheques: false, ...extra })
const CAJA = cuenta('cp-caja', 'Caja del depósito', { esCuentaCajaEfectivo: true })

function servidor(paraCobrar: unknown) {
  get.mockImplementation(async (url: string) => {
    if (url === '/api/v1/gastos/medios-pago') return MEDIOS
    if (url === '/api/v1/cuentas-corrientes/propias/para-cobrar') return paraCobrar
    if (url.startsWith('/api/v1/Cajas/activa')) return cajaActivaDe(url, 'Caja del depósito')
    if (url.startsWith('/api/v1/deudas/socios/p1/pendientes')) return []
    if (url.startsWith('/api/v1/socios-comerciales?')) return pagina([PROVEEDOR], 1)
    if (url === '/api/v1/socios-comerciales/p1') return { ...PROVEEDOR, puedeVerCuentaCorriente: true }
    return null
  })
}

const abrirMedio = async () => {
  await userEvent.press(await screen.findByRole('button', { name: 'Continuar a medios' }, ESPERA))
  await userEvent.press(await screen.findByRole('button', { name: 'Agregar un medio' }, ESPERA))
}
const hay = (n: string) => screen.queryByRole('radio', { name: n }) !== null

beforeEach(() => {
  jest.clearAllMocks()
  conPermisos([{ module: 'MOD_PAGOS', canRead: true, canCreate: true }, { module: 'CAP_VER_TESORERIA', canRead: true }])
})

describe('pago a un proveedor: medios que ofrece', () => {
  it('a quien opera solo el efectivo de su depósito no le ofrece transferencia ni cheque; el efectivo queda', async () => {
    servidor([CAJA])
    renderConQuery(<PagarRoute />)
    await abrirMedio()
    expect(await screen.findByRole('radio', { name: 'Efectivo' }, ESPERA)).toBeTruthy()
    expect(hay('Transferencia')).toBe(false)
    expect(hay('Cheque')).toBe(false)
  })

  it('quien ve todos los depósitos sigue viendo transferencia y cheque', async () => {
    servidor([CAJA, cuenta('cp-galicia', 'Galicia')])
    renderConQuery(<PagarRoute />)
    await abrirMedio()
    expect(await screen.findByRole('radio', { name: 'Transferencia' }, ESPERA)).toBeTruthy()
    expect(hay('Cheque')).toBe(true)
    expect(hay('Efectivo')).toBe(true)
  })
})
