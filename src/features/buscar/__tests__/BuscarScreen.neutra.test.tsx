import React from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, userEvent } from '@testing-library/react-native'
import { StyleSheet } from 'react-native'
import { radii, themeColors } from '@/libs/theme'
import { BuscarScreen } from '../BuscarScreen'

import { cajaDe } from '@/core/ui/fw/__testing__/tema'

const mockGet = jest.fn()
jest.mock('@/core/api/client', () => ({
  API_URL: 'http://api.test',
  api: { get: (url: string) => mockGet(url) },
}))

const mockPush = jest.fn()
const mockBack = jest.fn()
jest.mock('expo-router', () => ({
  useRouter: () => ({ push: mockPush, back: mockBack }),
}))

let mockPermisos: string[] = []
// 'MOD_X' otorga lectura; 'MOD_X:create' otorga esa acción.
const mockCanDo = (modulo: string, accion = 'read') => mockPermisos.includes(accion === 'read' ? modulo : `${modulo}:${accion}`)
jest.mock('@/core/auth/RequirePermission', () => ({
  usePermissions: () => ({ canDo: (m: string, a?: string) => mockCanDo(m, a) }),
}))

const CLIENTE = {
  id: 'c1',
  razonSocial: 'Abel SRL',
  direccion: 'Tarantino 1898',
  nombreFantasia: 'Autoservicio Abel',
  activo: true,
  saldoAmount: 214560,
  puedeVerSaldo: true,
  puedeVerCuentaCorriente: true,
  tieneDeudaVencida: true,
  deudaVencidaAmount: 84300,
}
const VENTA = {
  id: 'v1',
  codigoPedido: 'A00419',
  razonSocialCliente: 'Abel SRL',
  direccionCliente: 'Tarantino 1898',
  fecha: new Date().toISOString(),
  estado: 'EnPreparacion',
  tipoOperacion: 2,
  totalAmount: 88738.89,
}

function paginado(items: unknown[]) {
  return { items, page: 1, pageSize: 20, totalCount: items.length, totalPages: 1, hasNextPage: false }
}

function pintar() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(<QueryClientProvider client={qc}><BuscarScreen /></QueryClientProvider>)
}

beforeEach(() => {
  jest.clearAllMocks()
  mockPermisos = ['MOD_CLIENTES', 'MOD_VENTAS', 'MOD_CC']
  mockGet.mockImplementation((url: string) =>
    Promise.resolve(url.includes('/Ventas?') ? paginado([VENTA]) : paginado([CLIENTE])))
})

it('the search field on the top bar is a soft pill without border', () => {
  pintar()
  const caja = cajaDe(screen.getByLabelText('Buscar'))
  expect(caja).toMatchObject({ height: 52, borderRadius: radii.pastilla, backgroundColor: themeColors.light.surfaceAlt })
  expect(caja.borderWidth).toBeUndefined()
})

it('the result groups are flat content cards', async () => {
  pintar()
  await userEvent.type(screen.getByLabelText('Buscar'), 'abel')
  const fila = (await screen.findAllByText('Tarantino 1898'))[0]
  let n = fila.parent
  while (n && !(StyleSheet.flatten(n.props.style)?.overflow === 'hidden' && StyleSheet.flatten(n.props.style)?.borderRadius !== undefined)) n = n.parent
  expect(StyleSheet.flatten(n?.props.style).borderRadius).toBe(radii.tarjetaPlana)
})
