/**
 * Barra inferior de accesos rápidos (lámina CalleMiDia, D2): Mi día, Ventas, Clientes y Cobros.
 * Solo en teléfono; en tablet el menú está fijo y la barra no aparece. Cada acceso pide el mismo
 * permiso que su entrada del menú lateral.
 */
import React from 'react'
import { StyleSheet, Text } from 'react-native'
import { render, screen, userEvent } from '@testing-library/react-native'
import { ConAccesosRapidos } from '../AccesosRapidos'
import { PieFijo, ALTO_BARRA_CON_CENTRO, DIAMETRO_NUEVA_VENTA } from '@/core/ui/fw'

const mockPush = jest.fn()
const mockDispatch = jest.fn()
const mockCanDo = jest.fn()
const mockDims = jest.fn()

jest.mock('expo-secure-store', () => ({ setItemAsync: jest.fn(), getItemAsync: jest.fn() }))
jest.mock('expo-router', () => ({ useRouter: () => ({ push: mockPush }) }))
jest.mock('expo-router/react-navigation', () => ({
  useNavigation: () => ({ dispatch: mockDispatch }),
  DrawerActions: { openDrawer: () => ({ type: 'OPEN_DRAWER' }) },
}))
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 34, left: 0, right: 0 }),
}))
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => mockDims(),
}))
jest.mock('@/core/utils/haptics', () => ({ safeHaptics: { impact: jest.fn() } }))
jest.mock('@/core/auth/RequirePermission', () => ({
  usePermissions: () => ({
    canDo: mockCanDo,
    canRead: (m: string) => mockCanDo(m, 'read'),
    canCreate: (m: string) => mockCanDo(m, 'create'),
  }),
}))

const conAncho = (width: number) => mockDims.mockReturnValue({ width, height: 800, scale: 2, fontScale: 1 })
const conPermisos = (...pares: string[]) => mockCanDo.mockImplementation((m: string, a: string) => pares.includes(`${m}:${a}`))
const VENDEDOR = ['MOD_VENTAS:read', 'MOD_VENTAS:create', 'MOD_CLIENTES:read', 'MOD_CC:read', 'MOD_COMPRAS:read']

const pantalla = (activa: 'inicio' | 'ventas' | 'compras' | 'clientes' | 'cobros' = 'inicio') =>
  render(
    <ConAccesosRapidos activa={activa}>
      <Text>Contenido de la pantalla</Text>
    </ConAccesosRapidos>,
  )

const nombresDeLaBarra = () => screen.getAllByRole('button').map((b) => b.props.accessibilityLabel)

describe('ConAccesosRapidos y la barra del sistema', () => {
  const conPie = () =>
    render(
      <ConAccesosRapidos activa="inicio">
        <PieFijo testID="pie"><Text>Guardar</Text></PieFijo>
      </ConAccesosRapidos>,
    )
  it('en teléfono la barra inferior absorbe el inset: el pie de adentro no lo suma otra vez', () => {
    conAncho(390)
    conPermisos(...VENDEDOR)
    conPie()
    expect(screen.getByTestId('pie-contenido').props.style.paddingBottom).toBe(16)
  })
  it('en tablet no hay barra: el pie suma el inset', () => {
    conAncho(1194)
    conPermisos(...VENDEDOR)
    conPie()
    expect(screen.getByTestId('pie-contenido').props.style.paddingBottom).toBe(16 + 34)
  })
})

describe('ConAccesosRapidos', () => {
  beforeEach(() => {
    mockPush.mockClear()
    mockDispatch.mockClear()
  })

  it('en teléfono muestra la barra del diseño: Mi día, Ventas, Nueva venta al centro, Clientes y Cobros, en ese orden y nada más', () => {
    conAncho(390)
    conPermisos(...VENDEDOR)
    pantalla()

    expect(screen.getByText('Contenido de la pantalla')).toBeTruthy()
    expect(nombresDeLaBarra()).toEqual(['Mi día', 'Ventas', 'Nueva venta', 'Clientes', 'Cobros'])
  })

  it.each([600, 1194])('con %i px (tablet) no hay barra: el menú está fijo', (ancho) => {
    conAncho(ancho)
    conPermisos(...VENDEDOR)
    pantalla()

    expect(screen.getByText('Contenido de la pantalla')).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Cobros' })).toBeNull()
  })

  it('cada acceso lleva a su pantalla: Cobros abre las cuentas corrientes', async () => {
    conAncho(390)
    conPermisos(...VENDEDOR)
    const user = userEvent.setup()
    pantalla()

    await user.press(screen.getByRole('button', { name: 'Ventas' }))
    await user.press(screen.getByRole('button', { name: 'Clientes' }))
    await user.press(screen.getByRole('button', { name: 'Cobros' }))
    await user.press(screen.getByRole('button', { name: 'Mi día' }))
    await user.press(screen.getByRole('button', { name: 'Nueva venta' }))

    expect(mockPush.mock.calls.map(([r]) => r)).toEqual(['/(tabs)/ventas', '/(tabs)/socios', '/(tabs)/cuentas', '/(tabs)/', '/(tabs)/ventas/nueva'])
    expect(mockDispatch).not.toHaveBeenCalled()
  })

  it('marca la pantalla en la que está', () => {
    conAncho(390)
    conPermisos(...VENDEDOR)
    pantalla('ventas')

    expect(screen.getByRole('button', { name: 'Ventas' }).props.accessibilityState).toMatchObject({ selected: true })
    expect(screen.getByRole('button', { name: 'Mi día' }).props.accessibilityState).toMatchObject({ selected: false })
  })

  it('en Compras no hay acceso marcado y el "+" del centro es Nueva compra (el Fab de la lista ya no está en teléfono)', async () => {
    conAncho(390)
    conPermisos(...VENDEDOR, 'MOD_COMPRAS:create')
    pantalla('compras')

    expect(nombresDeLaBarra()).toEqual(['Mi día', 'Ventas', 'Nueva compra', 'Clientes', 'Cobros'])
    expect(screen.getByText('Nueva compra', { includeHiddenElements: true })).toBeTruthy()
    for (const b of screen.getAllByRole('button').filter((x) => x.props.accessibilityLabel !== 'Nueva compra')) expect(b.props.accessibilityState).toMatchObject({ selected: false })
    await userEvent.press(screen.getByRole('button', { name: 'Nueva compra' }))
    expect(mockPush.mock.calls.map(([r]) => r)).toEqual(['/(tabs)/compras/nueva'])
  })

  it('en Clientes el "+" es Nuevo cliente, con etiqueta visible', async () => {
    conAncho(390)
    conPermisos(...VENDEDOR, 'MOD_CLIENTES:create')
    pantalla('clientes')

    expect(nombresDeLaBarra()).toEqual(['Mi día', 'Ventas', 'Nuevo cliente', 'Clientes', 'Cobros'])
    expect(screen.getByText('Nuevo cliente', { includeHiddenElements: true })).toBeTruthy()
    await userEvent.press(screen.getByRole('button', { name: 'Nuevo cliente' }))
    expect(mockPush.mock.calls.map(([r]) => r)).toEqual(['/(tabs)/socios/nuevo'])
  })

  it('en Cobros el "+" es Nueva transferencia solo con permiso de transferir', async () => {
    conAncho(390)
    conPermisos(...VENDEDOR, 'MOD_PAGOS:create', 'MOD_PAGOS:read')
    const { unmount } = pantalla('cobros')

    expect(nombresDeLaBarra()).toEqual(['Mi día', 'Ventas', 'Nueva transferencia', 'Clientes', 'Cobros'])
    await userEvent.press(screen.getByRole('button', { name: 'Nueva transferencia' }))
    expect(mockPush.mock.calls.map(([r]) => r)).toEqual(['/(tabs)/tesoreria/transferencia'])
    unmount()

    // Cobros se ve con MOD_CC, pero sin permiso de pagos no puede transferir: no hay "+", ni cae a Nueva venta.
    conPermisos(...VENDEDOR)
    pantalla('cobros')
    expect(nombresDeLaBarra()).toEqual(['Mi día', 'Ventas', 'Clientes', 'Cobros'])
    expect(screen.queryByTestId('barra-centro')).toBeNull()
  })

  it.each(['compras', 'clientes'] as const)('quien vende pero no puede la acción de %s no ve "+" ahí (no cae a Nueva venta)', (activa) => {
    conAncho(390)
    conPermisos(...VENDEDOR)
    pantalla(activa)

    expect(screen.queryByRole('button', { name: 'Nueva venta' })).toBeNull()
    expect(screen.queryByTestId('barra-centro')).toBeNull()
    expect((StyleSheet.flatten(screen.getByLabelText('Acciones rápidas').props.style) as { height: number }).height).toBe(76 + 34)
  })

  it('quien compra pero no vende tiene "+" en Compras', () => {
    conAncho(390)
    conPermisos('MOD_COMPRAS:read', 'MOD_COMPRAS:create')
    pantalla('compras')

    expect(screen.getByRole('button', { name: 'Nueva compra' })).toBeTruthy()
  })

  it('un chofer (lee ventas, no las crea) ve Mi ruta y Cobros, sin Nueva venta ni Clientes', () => {
    conAncho(390)
    conPermisos('MOD_VENTAS:read', 'MOD_VIAJES:read', 'MOD_CC:read', 'MOD_CLIENTES:read')
    pantalla()

    expect(nombresDeLaBarra()).toEqual(['Mi ruta', 'Cobros'])
  })

  it('sin permiso de crear ventas no hay botón central', () => {
    conAncho(390)
    conPermisos('MOD_VENTAS:read', 'MOD_CLIENTES:read')
    pantalla()

    expect(screen.queryByRole('button', { name: 'Nueva venta' })).toBeNull()
    expect(screen.queryByTestId('barra-centro')).toBeNull()
  })

  it('el botón central queda dentro de los límites de la barra (Android no entrega toques afuera)', () => {
    conAncho(390)
    conPermisos(...VENDEDOR)
    pantalla()

    const barra = screen.getByLabelText('Acciones rápidas')
    const alto = (StyleSheet.flatten(barra.props.style) as { height: number }).height
    expect(alto).toBe(ALTO_BARRA_CON_CENTRO + 34)
    expect(DIAMETRO_NUEVA_VENTA + 16).toBeLessThanOrEqual(ALTO_BARRA_CON_CENTRO)
    expect(screen.getByRole('button', { name: 'Nueva venta' })).toBeTruthy()
  })

  it('sin botón central la barra conserva su alto de 76', () => {
    conAncho(390)
    conPermisos('MOD_CLIENTES:read')
    pantalla()

    const barra = screen.getByLabelText('Acciones rápidas')
    expect((StyleSheet.flatten(barra.props.style) as { height: number }).height).toBe(76 + 34)
  })

  it('sin permisos queda solo Mi día', () => {
    conAncho(390)
    conPermisos()
    pantalla()

    expect(nombresDeLaBarra()).toEqual(['Mi día'])
  })

  // S8 (T1): como la web (sidebar.tsx, entrada "Ventas / Presupuestos" con MOD_VENTAS:create), leer no alcanza.
  it('con Ventas o Pedidos solo en lectura no aparece Ventas: la web pide crear ventas', () => {
    conAncho(390)
    conPermisos('MOD_PEDIDOS:read')
    const { unmount } = pantalla()
    expect(nombresDeLaBarra()).toEqual(['Mi día'])
    unmount()

    conPermisos('MOD_VENTAS:read')
    pantalla()
    expect(nombresDeLaBarra()).toEqual(['Mi día'])
  })

  it('con crear ventas aparece Ventas', () => {
    conAncho(390)
    conPermisos('MOD_VENTAS:create')
    pantalla()

    expect(nombresDeLaBarra()).toEqual(['Mi día', 'Nueva venta', 'Ventas'])
  })

  it('Clientes pide MOD_CLIENTES y Cobros pide MOD_CC, como el menú lateral', () => {
    conAncho(390)
    conPermisos('MOD_CLIENTES:read')
    const { unmount } = pantalla()
    expect(nombresDeLaBarra()).toEqual(['Mi día', 'Clientes'])
    unmount()

    conPermisos('MOD_CC:read')
    pantalla()
    expect(nombresDeLaBarra()).toEqual(['Mi día', 'Cobros'])
  })
})
