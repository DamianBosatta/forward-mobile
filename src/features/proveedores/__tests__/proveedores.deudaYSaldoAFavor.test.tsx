import React from 'react'
import { screen, userEvent, waitFor, within } from '@testing-library/react-native'
import ProveedoresScreen from '../../../../app/(tabs)/proveedores/index'
import { api } from '@/core/api/client'
import { olvidarFiltros } from '@/core/hooks/useFiltroPersistente'
import { conTema, estilo, TEMAS } from '@/core/ui/fw/__testing__/tema'
import { formatImporte } from '@/core/ui/fw'
import { themeColors } from '@/libs/theme'
import { clienteDeLista, conPermisos, pagina, renderConQuery } from '../../clientes/__testing__/ayuda'
import { etiquetasDeSaldoDelProveedor } from '../lib/proveedor'

jest.mock('expo-router', () => ({
  useRouter: () => ({ push: jest.fn(), back: jest.fn(), replace: jest.fn() }),
  useNavigation: () => ({ dispatch: jest.fn() }),
}))
jest.mock('expo-router/react-navigation', () => ({ DrawerActions: { openDrawer: jest.fn() }, useNavigation: () => ({ dispatch: jest.fn() }) }))
jest.mock('@/core/api/client', () => ({ api: { get: jest.fn() }, API_URL: '' }))
const mockAncho = jest.fn(() => 390)
jest.mock('@/libs/useResponsive', () => ({
  useResponsive: () => ({ width: mockAncho(), isLarge: mockAncho() >= 600, isTablet: mockAncho() >= 600 }),
}))

const get = api.get as jest.Mock
const proveedor = (extra: Parameters<typeof clienteDeLista>[0]) =>
  clienteDeLista({ tipo: 'Proveedor', direccion: '', nombreFantasia: null, nombreContacto: null, saldoTstAmount: 0, saldoNormalAmount: 0, ...extra })
const LOS_DOS = proveedor({ id: 'p1', razonSocial: 'Con los dos', saldoAmount: 700, deudaAmount: 1000, saldoAFavorAmount: 300 })
const SOLO_FAVOR = proveedor({ id: 'p2', razonSocial: 'Solo a favor', saldoAmount: -450, deudaAmount: 0, saldoAFavorAmount: 450 })
const SOLO_DEUDA = proveedor({ id: 'p3', razonSocial: 'Solo deuda', saldoAmount: 820, deudaAmount: 820, saldoAFavorAmount: 0 })
const TAPADO = proveedor({ id: 'p4', razonSocial: 'Tapado', saldoAmount: 0, deudaAmount: 0, saldoAFavorAmount: 0, puedeVerSaldo: false })

let respuesta: Record<string, unknown>
let filas = [LOS_DOS, SOLO_FAVOR, SOLO_DEUDA, TAPADO]

beforeEach(() => {
  jest.clearAllMocks()
  olvidarFiltros()
  mockAncho.mockReturnValue(390)
  filas = [LOS_DOS, SOLO_FAVOR, SOLO_DEUDA, TAPADO]
  respuesta = { saldoTotal: 1820, saldoAFavorTotal: 750 }
  conPermisos([{ module: 'MOD_PROVEEDORES', canRead: true }, { module: 'MOD_CC', canRead: true }])
  get.mockImplementation(async () => ({ ...pagina(filas, filas.length), ...respuesta }))
})

const fila = (nombre: string) => within(screen.getByLabelText(new RegExp(`^${nombre}`)))
const total = () => within(screen.getByTestId('pie-proveedores'))

describe.each(TEMAS)('deuda y saldo a favor del proveedor (%s)', (tema) => {
  beforeEach(() => conTema(tema))

  it.each([390, 1024])('la fila muestra lo que debemos y, más discreto, lo que tenemos a favor (ancho %i)', async (ancho) => {
    mockAncho.mockReturnValue(ancho)
    renderConQuery(<ProveedoresScreen />)
    await screen.findByText('Con los dos')

    const dos = fila('Con los dos')
    expect(dos.getByText('Le debo')).toBeTruthy()
    expect(estilo(dos.getByText(formatImporte(1000))).fontSize).toBeGreaterThan(estilo(dos.getByText(formatImporte(300))).fontSize as number)
    expect(dos.getByText('A favor')).toBeTruthy()
    expect(dos.queryByText(formatImporte(700))).toBeNull()

    const favor = fila('Solo a favor')
    expect(favor.getByText('A favor')).toBeTruthy()
    expect(favor.getByText(formatImporte(450))).toBeTruthy()
    expect(favor.queryByText('Le debo')).toBeNull()
    expect(favor.queryByText('Me debe')).toBeNull()

    expect(fila('Solo deuda').queryByText('A favor')).toBeNull()
  })

  it.each([390, 1024])('el total dice lo que debemos y aparte lo que tenemos a favor (ancho %i)', async (ancho) => {
    mockAncho.mockReturnValue(ancho)
    renderConQuery(<ProveedoresScreen />)
    await screen.findByText('Les debo en total')

    expect(total().getByText(formatImporte(1820))).toBeTruthy()
    expect(total().getByText('A favor')).toBeTruthy()
    expect(estilo(total().getByText(formatImporte(750))).color).toBe(themeColors[tema].text)
  })
})

it.each([0, null])('con el saldo a favor en %p el total no lo menciona', async (aFavor) => {
  respuesta = { saldoTotal: 1820, saldoAFavorTotal: aFavor }
  filas = [SOLO_DEUDA]
  renderConQuery(<ProveedoresScreen />)
  await screen.findByText('Les debo en total')

  expect(total().queryByText('A favor')).toBeNull()
})

it('un proveedor con el saldo tapado no muestra ni "Al día" ni "A favor"', async () => {
  filas = [TAPADO]
  respuesta = { saldoTotal: null, saldoAFavorTotal: null }
  renderConQuery(<ProveedoresScreen />)
  await screen.findByText('Tapado')

  expect(screen.queryByText('Al día')).toBeNull()
  expect(screen.queryByText('A favor')).toBeNull()
})

it('sin cuenta corriente no se ve el saldo a favor, ni en las filas ni en el total', async () => {
  conPermisos([{ module: 'MOD_PROVEEDORES', canRead: true }])
  renderConQuery(<ProveedoresScreen />)
  await screen.findByText('Con los dos')

  await waitFor(() => expect(screen.queryByText('A favor')).toBeNull())
  expect(screen.queryByText(formatImporte(750))).toBeNull()
})

it('los tres puntos dicen lo que debemos y lo que tenemos a favor', async () => {
  filas = [LOS_DOS]
  respuesta = { saldoTotal: 1000, saldoAFavorTotal: 300 }
  renderConQuery(<ProveedoresScreen />)
  await screen.findByText('Con los dos')
  await userEvent.press(screen.getByRole('button', { name: 'Más acciones de Con los dos' }))

  expect(await screen.findByText(`Le debo ${formatImporte(1000)}\nA favor ${formatImporte(300)}`)).toBeTruthy()
})

it('el elegidor de Cuentas usa la misma regla', () => {
  expect(etiquetasDeSaldoDelProveedor(LOS_DOS).map((s) => s.etiqueta)).toEqual(['Le debemos', 'A favor'])
  expect(etiquetasDeSaldoDelProveedor(SOLO_FAVOR).map((s) => [s.etiqueta, s.monto])).toEqual([['A favor', 450]])
})
