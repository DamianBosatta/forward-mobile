/**
 * Auditoría 12, S11: sin señal y sin nada guardado, React Query deja la consulta en pausa (sin datos, sin carga y sin
 * error). Las listas y los detalles tienen que decir "Sin conexión", no "no hay nada" ni quedarse cargando. Con lo
 * guardado, se sigue viendo.
 */
import React from 'react'
import { onlineManager, QueryClientProvider } from '@tanstack/react-query'
import { act, render, screen } from '@testing-library/react-native'
import ProveedoresScreen from '../../../../app/(tabs)/proveedores/index'
import SociosScreen from '../../../../app/(tabs)/socios/index'
import CuentasScreen from '../../../../app/(tabs)/cuentas/index'
import { useAuthStore } from '@/core/auth/store/auth.store'
import { olvidarFiltros } from '@/core/hooks/useFiltroPersistente'
import { crearQueryClient } from '@/core/query/queryClient'
import { conTema, TEMAS } from '@/core/ui/fw/__testing__/tema'
import { BandejaAutorizaciones } from '@/features/autorizaciones/components/BandejaAutorizaciones'
import { CompraDetalle } from '@/features/compras/components/CompraDetalle'
import { BandejaAvisos } from '@/features/notificaciones/BandejaAvisos'
import { DetalleDePago } from '@/features/pagos/components/DetalleDePago'
import { clienteDeLista, pagina } from '@/features/clientes/__testing__/ayuda'

const mockGet = jest.fn()
jest.mock('@/core/api/client', () => ({
  ...jest.requireActual('@/core/api/client'),
  API_URL: 'http://api.test',
  api: { get: (url: string) => mockGet(url), post: jest.fn() },
}))
jest.mock('expo-router', () => ({
  useRouter: () => ({ push: jest.fn(), back: jest.fn(), replace: jest.fn() }),
  useNavigation: () => ({ dispatch: jest.fn() }),
  useLocalSearchParams: () => ({}),
}))
jest.mock('expo-router/react-navigation', () => ({ useNavigation: () => ({ dispatch: jest.fn() }), DrawerActions: { openDrawer: jest.fn() } }))
jest.mock('@/core/ui/fw/useMenuLeading', () => ({ useMenuLeading: () => undefined }))
const mockAncho = jest.fn(() => 390)
jest.mock('@/libs/useResponsive', () => ({
  useResponsive: () => ({ width: mockAncho(), isTablet: mockAncho() >= 600, isLarge: mockAncho() >= 600, isTabletLandscape: mockAncho() >= 900 }),
}))

const MODULOS = ['MOD_PROVEEDORES', 'MOD_CLIENTES', 'MOD_CC', 'MOD_VENTAS', 'MOD_COMPRAS', 'MOD_PAGOS', 'CAP_VER_TESORERIA', 'CAP_AUTORIZAR_VENTA']

const montar = (ui: React.ReactElement, cliente = crearQueryClient({ retry: false })) => ({
  cliente,
  ...render(<QueryClientProvider client={cliente}>{ui}</QueryClientProvider>),
})

beforeEach(() => {
  jest.clearAllMocks()
  olvidarFiltros()
  mockAncho.mockReturnValue(390)
  useAuthStore.setState({
    user: { id: 'u1', username: 'marina', roles: [], permissions: MODULOS.map((module) => ({ module, canRead: true, canUpdate: true })) },
  } as never)
})
afterEach(() => { act(() => { onlineManager.setOnline(true) }) })

const PANTALLAS: [string, () => React.ReactElement, string, RegExp][] = [
  ['proveedores', () => <ProveedoresScreen />, 'No pudimos cargar los proveedores', /proveedores?\.$|no hay proveedores/i],
  ['socios', () => <SociosScreen />, 'No pudimos cargar los clientes', /Todavía no hay clientes/],
  ['cuentas', () => <CuentasScreen />, 'No pudimos cargar los clientes', /Ningún cliente te debe/],
  ['autorizaciones', () => <BandejaAutorizaciones rutaDetalle={(id) => `/d/${id}`} detalle={() => <></>} />, 'No pudimos cargar las autorizaciones', /No hay ventas por autorizar/],
  ['avisos', () => <BandejaAvisos />, 'No pudimos cargar los avisos', /No tenés avisos/],
  ['detalle de pago', () => <DetalleDePago id="p1" onVolver={jest.fn()} />, 'No pudimos cargar el pago', /No se pudo cargar el pago/],
]

describe.each(TEMAS)('sin señal y sin nada guardado (%s)', (tema) => {
  beforeEach(() => conTema(tema))

  it.each(PANTALLAS)('%s dice que no hay conexión', async (_nombre, ui, titulo, frase) => {
    onlineManager.setOnline(false)
    montar(ui())
    expect(await screen.findByRole('header', { name: titulo })).toBeTruthy()
    expect(screen.queryByText(frase)).toBeNull()
    expect(mockGet).not.toHaveBeenCalled()
  })

  it('el detalle de compra lo dice en vez de quedar cargando', async () => {
    onlineManager.setOnline(false)
    montar(<CompraDetalle id="c1" onVolver={jest.fn()} />)
    expect(await screen.findByText(/Sin conexión/)).toBeTruthy()
  })
})

it('en tablet, la bandeja sin señal no promete que no hay ventas en el panel del detalle', async () => {
  mockAncho.mockReturnValue(1024)
  onlineManager.setOnline(false)
  montar(<BandejaAutorizaciones rutaDetalle={(id) => `/d/${id}`} detalle={() => <></>} />)
  expect(await screen.findByRole('header', { name: 'No pudimos cargar las autorizaciones' })).toBeTruthy()
  expect(screen.queryByText(/Cuando una venta necesite/)).toBeNull()
})

it.each([
  ['proveedores', () => <ProveedoresScreen />],
  ['socios', () => <SociosScreen />],
])('%s: con lo guardado y sin señal las filas siguen', async (_nombre, ui) => {
  mockGet.mockImplementation(async () => pagina([clienteDeLista({ id: 'x1', razonSocial: 'Guardado SA', direccion: '', nombreFantasia: null })], 1))
  const primera = montar(ui())
  await screen.findAllByText(/Guardado SA/)
  primera.unmount()

  act(() => { onlineManager.setOnline(false) })
  montar(ui(), primera.cliente)
  expect(await screen.findAllByText(/Guardado SA/)).toBeTruthy()
  expect(screen.queryByRole('header', { name: /No pudimos cargar/ })).toBeNull()
  primera.cliente.clear()
})
