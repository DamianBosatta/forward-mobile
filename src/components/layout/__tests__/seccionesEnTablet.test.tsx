import React from 'react'
import { SectionList } from 'react-native'
import { screen, userEvent, within } from '@testing-library/react-native'
import { api } from '@/core/api/client'
import { conTema, TEMAS } from '@/core/ui/fw/__testing__/tema'
import { clienteDeLista, conPermisos, pagina, renderConQuery } from '@/features/clientes/__testing__/ayuda'
import ClientesScreen from '../../../../app/(tabs)/socios/index'
import ProveedoresScreen from '../../../../app/(tabs)/proveedores/index'
import CuentasScreen from '../../../../app/(tabs)/cuentas/index'

const mockPush = jest.fn()
jest.mock('expo-secure-store', () => ({ setItemAsync: jest.fn(), getItemAsync: jest.fn() }))
jest.mock('@/core/ui/fw/useMenuLeading', () => ({ useMenuLeading: () => undefined }))
jest.mock('expo-router', () => ({
  useRouter: () => ({ push: mockPush, back: jest.fn(), replace: jest.fn() }),
  useNavigation: () => ({ dispatch: jest.fn() }),
  useLocalSearchParams: () => ({}),
}))
jest.mock('expo-router/react-navigation', () => ({ DrawerActions: { openDrawer: jest.fn() } }))
jest.mock('@/core/api/client', () => ({ api: { get: jest.fn() }, API_URL: '' }))
const mockAncho = jest.fn(() => 768)
jest.mock('@/libs/useResponsive', () => ({
  useResponsive: () => ({ width: mockAncho(), isLarge: mockAncho() >= 600, isTablet: mockAncho() >= 600, isTabletLandscape: mockAncho() >= 1000 }),
}))

jest.setTimeout(15_000)

const SECCIONES = [
  { seccion: 'Clientes', Pantalla: ClientesScreen, subtitulo: 'Mi cartera', accion: 'Nuevo cliente', ruta: '/(tabs)/socios/nuevo' },
  { seccion: 'Proveedores', Pantalla: ProveedoresScreen, subtitulo: 'A quién le compramos', accion: 'Nuevo proveedor', ruta: '/(tabs)/proveedores/nuevo' },
  { seccion: 'Cuentas', Pantalla: CuentasScreen, subtitulo: null, accion: 'Nueva transferencia', ruta: '/(tabs)/tesoreria/transferencia' },
] as const

const PERMISOS = [
  { module: 'MOD_CLIENTES', canRead: true, canCreate: true },
  { module: 'MOD_PROVEEDORES', canRead: true, canCreate: true },
  { module: 'MOD_CC', canRead: true },
  { module: 'MOD_PAGOS', canRead: true, canCreate: true },
]

beforeEach(() => {
  jest.clearAllMocks()
  conPermisos(PERMISOS)
  ;(api.get as jest.Mock).mockResolvedValue(pagina([clienteDeLista()], 1))
})

const CASOS = TEMAS.flatMap((tema) => SECCIONES.map((s) => ({ ...s, tema })))

describe.each(CASOS)('$seccion ($tema)', ({ Pantalla, subtitulo, accion, ruta, tema }) => {
  beforeEach(() => conTema(tema))

  it.each([768, 1194])('on a %s wide tablet the action sits in the top bar and nothing floats', async (ancho) => {
    mockAncho.mockReturnValue(ancho)
    renderConQuery(<Pantalla />)

    const enLaBarra = within(await screen.findByTestId('topbar-accion')).getByRole('button', { name: accion })
    expect(screen.getAllByRole('button', { name: accion })).toHaveLength(1)
    if (subtitulo) expect(screen.getByText(subtitulo)).toBeTruthy()
    await userEvent.press(enLaBarra)
    expect(mockPush.mock.calls[0][0]).toBe(ruta)
  })

  it('on a phone the top bar has no action', async () => {
    mockAncho.mockReturnValue(390)
    renderConQuery(<Pantalla />)

    await screen.findAllByRole('button', { name: accion })
    expect(screen.queryByTestId('topbar-accion')).toBeNull()
  })

  it('without permission the tablet shows no action', () => {
    mockAncho.mockReturnValue(768)
    conPermisos([{ module: 'MOD_CC', canRead: true }])
    renderConQuery(<Pantalla />)

    expect(screen.queryByTestId('topbar-accion')).toBeNull()
    expect(screen.queryByRole('button', { name: accion })).toBeNull()
  })
})

it('on a tablet the client list reserves no room for a floating button', async () => {
  mockAncho.mockReturnValue(768)
  renderConQuery(<ClientesScreen />)
  await screen.findByTestId('topbar-accion')

  expect(screen.UNSAFE_getByType(SectionList).props.contentContainerStyle.paddingBottom).toBe(24)
})
