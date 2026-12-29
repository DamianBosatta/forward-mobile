import React from 'react'
import { act, fireEvent, render, screen, userEvent, waitFor } from '@testing-library/react-native'
import { onlineManager, QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { useAuthStore } from '@/core/auth/store/auth.store'
import { DEPOSITO_CENTRAL_ID } from '@/core/constants/depositos'
import { cambiarEstado, encolarVenta, EnvioVentasSinSenal } from '@/features/venta-sin-senal'

// La ruta ventas/index muestra la lista nueva a cualquier usuario (sin switch), con el bloque Pendientes de enviar (V9) arriba.
const mockDisco = new Map<string, string>()
jest.mock('@/core/utils/storage', () => ({
  storage: {
    set: (k: string, v: string) => mockDisco.set(k, v),
    getString: (k: string) => mockDisco.get(k),
    remove: (k: string) => mockDisco.delete(k),
  },
  zustandStorage: { setItem: () => undefined, getItem: () => null, removeItem: () => undefined },
}))
jest.mock('@react-native-community/netinfo', () => ({ addEventListener: jest.fn(() => () => undefined) }))
jest.mock('expo-secure-store', () => ({ setItemAsync: jest.fn(), getItemAsync: jest.fn() }))
const mockGet = jest.fn()
const mockPost = jest.fn()
jest.mock('@/core/api/client', () => ({ ...jest.requireActual('@/core/api/client'), api: { get: (...a: unknown[]) => mockGet(...a), post: (...a: unknown[]) => mockPost(...a) } }))
jest.mock('@/core/realtime/stockEnVivo', () => ({
  ...jest.requireActual('@/core/realtime/stockEnVivo'),
  gestorStock: { suscribir: () => () => {}, reintentar: jest.fn(), enVivo: () => false, veCantidades: () => true },
}))
jest.mock('expo-router', () => ({ useRouter: () => ({ push: jest.fn(), replace: jest.fn() }), useNavigation: () => ({ dispatch: jest.fn() }), useLocalSearchParams: () => ({}) }))
jest.mock('expo-router/react-navigation', () => ({ DrawerActions: { openDrawer: jest.fn() }, useNavigation: () => ({ dispatch: jest.fn() }), useFocusEffect: jest.fn() }))
jest.mock('@/core/auth/RequirePermission', () => ({
  RequirePermission: ({ children }: { children: React.ReactNode }) => <>{children}</>,
  usePermissions: () => ({ canDo: () => true, canCreate: () => true, canRead: () => true, canUpdate: () => true }),
}))
jest.mock('@/core/ui', () => {
  const { View } = require('react-native')
  const Pasa = ({ children }: { children?: React.ReactNode }) => <View>{children}</View>
  return { TopHeaderActions: Pasa, RequirePermission: Pasa, GlassCard: Pasa }
})
jest.mock('moti', () => ({ MotiView: ({ children }: { children: React.ReactNode }) => <>{children}</> }))

import VentasRoute from '../../../../../app/(tabs)/ventas/index'

function loguear(roles: string[]) {
  useAuthStore.setState({ user: { id: 'u', username: 'u', roles: roles as never, permissions: [] }, isAuthenticated: true })
}

const pintar = () => render(
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
    <VentasRoute />
  </QueryClientProvider>,
)

/** Una venta guardada en el teléfono; sin `estado` queda esperando para enviarse. */
function guardar(estado?: Parameters<typeof cambiarEstado>[2]) {
  const v = encolarVenta('u', {
    alta: {
      clienteId: 'c1', depositoId: DEPOSITO_CENTRAL_ID, tipoOperacion: 2, metodoEntrega: 1, entregaInmediata: false,
      descuentoGeneral: 0, items: [{ productoId: 'p1', cantidad: 6, descuentoPorcentaje: 0 }], claveIdempotencia: 'mobile-p1',
    },
    cliente: { razonSocial: 'Almacén Luis' } as never, visto: { total: 600, precios: { p1: 100 } },
  })
  if (estado) cambiarEstado('u', v.clave, estado)
}

const bloque = () => screen.queryByRole('header', { name: /^Pendientes de enviar/ })
const vacia = () => screen.findByText('No hay ventas con estos filtros.')

beforeEach(() => {
  mockDisco.clear()
  mockGet.mockReset()
  mockPost.mockReset()
  mockGet.mockImplementation((url: string) =>
    Promise.resolve(url.includes('borradores/mios') ? [] : { items: [], page: 1, pageSize: 20, totalCount: 0, totalPages: 0, hasNextPage: false }))
  loguear(['Vendedor'])
})

describe('ruta de ventas: la lista nueva es la única, para todos', () => {
  it.each([['Vendedor'], ['Administrador']])('un %s ve la lista nueva', async (rol) => {
    loguear([rol])
    pintar()
    expect(await vacia()).toBeTruthy()
    expect(screen.getByRole('radio', { name: 'Pedidos' })).toBeTruthy()
    expect(screen.queryByText('VENTAS')).toBeNull()
  })
})

describe('ruta de ventas: «Pendientes de enviar» (S13)', () => {
  it('con una venta esperando muestra el bloque en Pedidos y en Presupuestos, y no en Borradores', async () => {
    guardar()
    pintar()
    await vacia()
    expect(bloque()).toBeTruthy()
    await userEvent.press(screen.getByRole('radio', { name: 'Presupuestos' }))
    expect(bloque()).toBeTruthy()
    await userEvent.press(screen.getByRole('radio', { name: 'Borradores' }))
    expect(bloque()).toBeNull()
  })

  it('con una venta que el servidor rechazó muestra el bloque y el motivo', async () => {
    guardar({ tipo: 'revisar', mensaje: 'El servidor la rechazó.' })
    pintar()
    await vacia()
    expect(bloque()).toBeTruthy()
    expect(screen.getByText('El servidor la rechazó.')).toBeTruthy()
  })

  it.each([
    ['solo con ventas ya enviadas', () => guardar({ tipo: 'enviada', ventaId: 'v9', codigo: 'A1', estado: null })],
    ['sin ventas en el teléfono', () => {}],
  ])('%s no lo muestra', async (_cual, preparar) => {
    preparar()
    pintar()
    await vacia()
    expect(bloque()).toBeNull()
    expect(screen.queryByText(/Almacén Luis/)).toBeNull()
  })

  it('sin conexión y sin nada guardado de la lista, se ve igual', async () => {
    onlineManager.setOnline(false)
    try {
      guardar()
      pintar()
      expect(await screen.findByText('No pudimos cargar las ventas')).toBeTruthy()
      expect(bloque()).toBeTruthy()
    } finally {
      onlineManager.setOnline(true)
    }
  })

  it('va arriba de los filtros', async () => {
    guardar()
    pintar()
    await vacia()
    // Las consultas devuelven en el orden del árbol.
    expect(screen.getAllByText(/^(Pendientes de enviar|Filtros)/).map((t) => t.props.children)).toEqual(['Pendientes de enviar (1)', 'Filtros'])
  })

  it('al mandar con «Enviar ahora» vuelve a pedir la lista, para que no se cargue la venta dos veces', async () => {
    let sinRed = true
    mockPost.mockImplementation(async (url: string) => {
      if (sinRed) throw new TypeError('Network request failed')
      return url.endsWith('vista-previa')
        ? { rechazos: [], total: 600, lineas: [{ productoId: 'p1', precioBase: 100 }] }
        : { ventaId: 'v1', version: 1, message: '', estado: 2 }
    })
    const pedidosDeLista = () => mockGet.mock.calls.filter((c) => /\/Ventas(\?|$)/.test(String(c[0]))).length
    guardar()
    render(
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: 30_000 } } })}>
        <EnvioVentasSinSenal />
        <VentasRoute />
      </QueryClientProvider>,
    )
    await vacia()
    // El envío automático ya falló y espera su reintento: manda el vendedor.
    await waitFor(() => expect(mockPost).toHaveBeenCalled())
    await act(async () => {})
    const antes = pedidosDeLista()
    sinRed = false
    fireEvent.press(screen.getByText('Enviar ahora'))
    await act(async () => { await new Promise((r) => setTimeout(r, 500)) })
    expect(bloque()).toBeNull()
    expect(pedidosDeLista()).toBeGreaterThan(antes)
  })
})
