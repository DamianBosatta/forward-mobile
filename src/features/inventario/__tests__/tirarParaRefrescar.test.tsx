/**
 * MR-09 (audit 10): pull to refresh in the stock lists. Rule (plan-mejoras-auditoria-10, MR-09): "agregar
 * `RefreshControl` (tirar para refrescar) a las cinco listas, con un test de que refrescar dispara un refetch".
 */
import React from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, render, screen, waitFor } from '@testing-library/react-native'
import { RefreshControl } from 'react-native'
import CatalogoScreen from '../../../../app/(tabs)/inventario/index'
import StockScreen from '../../../../app/(tabs)/inventario/stock'
import { MovimientosDeStock } from '../components/MovimientosDeStock'
import { useAuthStore } from '@/features/auth/store/auth.store'
import { fichaDeCatalogo } from '@/features/catalogo/testing/fichasDeCatalogo'

jest.mock('@/core/ui/fw/useMenuLeading', () => ({ useMenuLeading: () => undefined }))
jest.mock('@/libs/useResponsive', () => ({ useResponsive: () => ({ width: 390 }) }))
jest.mock('expo-router', () => ({ useNavigation: () => ({ dispatch: jest.fn() }), useLocalSearchParams: () => ({}), useRouter: () => ({ push: jest.fn() }) }))
jest.mock('expo-router/react-navigation', () => ({ DrawerActions: { openDrawer: jest.fn() }, useFocusEffect: jest.fn() }))
jest.mock('@/core/api/client', () => ({ API_URL: 'http://api.test', api: { get: jest.fn(), post: jest.fn() } }))

const { api } = jest.requireMock('@/core/api/client') as { api: { get: jest.Mock; post: jest.Mock } }
jest.setTimeout(15_000)

const pagina = (items: unknown[]) => ({ items, page: 1, pageSize: 20, totalCount: items.length, totalPages: 1, hasNextPage: false })
const PRODUCTO = { id: 'p1', nombre: 'Make Lavajean', codigoPropio: 'PRO06787', precioVenta: 1000, esPadreDeVariantes: false, activo: true }
const MOVIMIENTO = { id: 'm1', tipoLabel: 'Ingreso', cantidad: 5, fecha: '2026-12-01T13:00:00Z', usuarioNombre: 'Marta' }
const RESUMEN = { totales: { filas: 1, articulos: 1, sinStock: 0, enAlerta: 0, conStock: 1, sinPeso: 0 }, depositos: [], lineas: [], marcas: [] }

function servidor(url: string) {
  if (url.startsWith('/api/v1/Stocks/resumen')) return Promise.resolve(RESUMEN)
  if (url.startsWith('/api/v1/Stocks/movimientos?')) return Promise.resolve(pagina([MOVIMIENTO]))
  if (url.startsWith('/api/v1/Stocks?')) return Promise.resolve(pagina([]))
  if (url.startsWith('/api/v1/Productos/catalogo-stock?')) return Promise.resolve(pagina([]))
  if (url.startsWith('/api/v1/catalogo?')) return Promise.resolve(pagina([fichaDeCatalogo(PRODUCTO)]))
  return Promise.reject(new Error(`sin respuesta para ${url}`))
}
const pedidosA = (prefijo: string) => api.get.mock.calls.filter(([url]) => String(url).startsWith(prefijo)).length

function pintar(el: React.ReactElement) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } })
  render(<QueryClientProvider client={qc}>{el}</QueryClientProvider>)
}

/** Pulls the list down and waits for the refetch to settle. */
async function tirarParaRefrescar() {
  await act(async () => { await screen.UNSAFE_getByType(RefreshControl).props.onRefresh() })
}

beforeEach(() => {
  api.get.mockReset().mockImplementation(servidor)
  api.post.mockReset().mockResolvedValue([])
  useAuthStore.setState({
    user: {
      id: 'u1', username: 'u', roles: ['Vendedor'] as never,
      permissions: [{ module: 'MOD_CATALOGO', canRead: true }, { module: 'MOD_STOCK', canRead: true }, { module: 'CAP_VER_CANTIDADES_STOCK', canRead: true }] as never,
    },
  })
})

describe('tirar para refrescar vuelve a pedir la lista', () => {
  it('Catálogo', async () => {
    pintar(<CatalogoScreen />)
    await screen.findByText('Make Lavajean')
    const antes = pedidosA('/api/v1/catalogo?')

    await tirarParaRefrescar()

    expect(pedidosA('/api/v1/catalogo?')).toBe(antes + 1)
    expect(screen.UNSAFE_getByType(RefreshControl).props.refreshing).toBe(false)
  })

  it.each([
    ['con cantidades', true, '/api/v1/Stocks?'],
    ['sin cantidades', false, '/api/v1/Productos/catalogo-stock?'],
  ] as const)('Stock por depósito (%s)', async (_caso, conCantidades, url) => {
    if (!conCantidades) {
      useAuthStore.setState({
        user: { id: 'u1', username: 'u', roles: ['Vendedor'] as never, permissions: [{ module: 'MOD_STOCK', canRead: true }] as never },
      })
    }
    pintar(<StockScreen />)
    await screen.findByLabelText('Buscar por código o nombre')
    await waitFor(() => expect(pedidosA(url)).toBeGreaterThan(0))
    await act(async () => { await new Promise((r) => setTimeout(r, 20)) })
    const antes = pedidosA(url)

    await tirarParaRefrescar()

    expect(pedidosA(url)).toBe(antes + 1)
  })

  it('Movimientos de un producto', async () => {
    pintar(<MovimientosDeStock visible productoId="p1" producto="Make Lavajean" onCerrar={jest.fn()} />)
    await screen.findByText('Marta')
    const antes = pedidosA('/api/v1/Stocks/movimientos?')

    await tirarParaRefrescar()

    expect(pedidosA('/api/v1/Stocks/movimientos?')).toBe(antes + 1)
  })
})
