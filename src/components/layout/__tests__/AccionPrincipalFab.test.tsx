import React from 'react'
import { render, screen, userEvent } from '@testing-library/react-native'
import type { SeccionPrincipal } from '../accionPrincipal'
import { themeColors } from '@/libs/theme'
import { conTema, estilo, TEMAS } from '@/core/ui/fw/__testing__/tema'
import { useAccionEnBarra } from '../AccionPrincipalFab'

const mockPush = jest.fn()
const mockCanDo = jest.fn()
const mockDims = jest.fn()

jest.mock('expo-secure-store', () => ({ setItemAsync: jest.fn(), getItemAsync: jest.fn() }))
jest.mock('expo-router', () => ({ useRouter: () => ({ push: mockPush }) }))
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }))
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({ __esModule: true, default: () => mockDims() }))
jest.mock('@/core/auth/RequirePermission', () => ({
  usePermissions: () => ({
    canDo: mockCanDo,
    canRead: (m: string) => mockCanDo(m, 'read'),
    canCreate: (m: string) => mockCanDo(m, 'create'),
  }),
}))

const conAncho = (width: number) => mockDims.mockReturnValue({ width, height: 800, scale: 2, fontScale: 1 })
const conPermisos = (...pares: string[]) => mockCanDo.mockImplementation((m: string, a: string) => pares.includes(`${m}:${a}`))
const TRANSFERIR = ['MOD_PAGOS:create', 'MOD_PAGOS:read', 'MOD_CC:read']

function EnBarra({ seccion }: { seccion: SeccionPrincipal }) {
  return <>{useAccionEnBarra(seccion)}</>
}

describe.each(TEMAS)('section action in the top bar on a tablet (%s)', (tema) => {
  beforeEach(() => {
    conTema(tema)
    mockPush.mockClear()
    conAncho(1024)
  })
  afterEach(() => conTema('light'))

  it.each([
    ['inicio', ['MOD_VENTAS:create'], 'Nueva venta', '/(tabs)/ventas/nueva'],
    ['ventas', ['MOD_VENTAS:create'], 'Nueva venta', '/(tabs)/ventas/nueva'],
    ['compras', ['MOD_COMPRAS:create'], 'Nueva compra', '/(tabs)/compras/nueva'],
    ['clientes', ['MOD_CLIENTES:create'], 'Nuevo cliente', '/(tabs)/socios/nuevo'],
    ['cobros', TRANSFERIR, 'Nueva transferencia', '/(tabs)/tesoreria/transferencia'],
  ] as const)('%s: pastilla "%s" en la barra que abre su destino', async (seccion, permisos, label, ruta) => {
    conPermisos(...permisos)
    render(<EnBarra seccion={seccion} />)
    const boton = screen.getByRole('button', { name: label })
    expect(screen.getByText(label)).toBeTruthy()
    expect(estilo(boton)).toMatchObject({ backgroundColor: themeColors[tema].fabBg, position: 'relative' })
    await userEvent.press(boton)
    expect(mockPush.mock.calls[0][0]).toBe(ruta)
  })

  it.each(['inicio', 'ventas', 'compras', 'clientes', 'cobros'] as const)('%s sin permiso: no se dibuja', (seccion) => {
    conPermisos()
    render(<EnBarra seccion={seccion} />)
    expect(screen.queryByRole('button')).toBeNull()
  })

  it('en tablet vertical (768) también se dibuja', () => {
    conAncho(768)
    conPermisos('MOD_COMPRAS:create')
    render(<EnBarra seccion="compras" />)
    expect(screen.getByRole('button', { name: 'Nueva compra' })).toBeTruthy()
  })

  it('en teléfono no dibuja nada: el "+" va en la barra', () => {
    conAncho(390)
    conPermisos('MOD_COMPRAS:create')
    render(<EnBarra seccion="compras" />)
    expect(screen.queryByRole('button')).toBeNull()
  })
})
