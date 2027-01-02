// S11: a query React Query paused (no network, nothing saved) says "no signal", never "empty" or "loading".
import React from 'react'
import { onlineManager, QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, render, screen, userEvent } from '@testing-library/react-native'
import { useAuthStore } from '@/core/auth/store/auth.store'
import CatalogoScreen from '../../../../app/(tabs)/inventario/index'
import StockScreen from '../../../../app/(tabs)/inventario/stock'
import { FraganciasDeLinea } from '../components/FraganciasDeLinea'
import { MovimientosDeStock } from '../components/MovimientosDeStock'

jest.mock('@/core/ui/fw/useMenuLeading', () => ({ useMenuLeading: () => undefined }))
jest.mock('@/libs/useResponsive', () => ({ useResponsive: () => ({ width: 390 }) }))
jest.mock('expo-router', () => ({ router: { push: jest.fn() }, useNavigation: () => ({ dispatch: jest.fn() }), useLocalSearchParams: () => ({}), useRouter: () => ({ push: jest.fn() }) }))
jest.mock('expo-router/react-navigation', () => ({ DrawerActions: { openDrawer: jest.fn() }, useFocusEffect: jest.fn() }))
jest.mock('@/core/api/client', () => ({ API_URL: 'http://api.test', api: { get: jest.fn(), post: jest.fn() } }))

const { api } = jest.requireMock('@/core/api/client') as { api: { get: jest.Mock; post: jest.Mock } }
jest.setTimeout(15_000)

const vacia = { items: [], page: 1, pageSize: 20, totalCount: 0, totalPages: 0, hasNextPage: false }
const RESUMEN = { totales: { filas: 0, articulos: 0, sinStock: 0, enAlerta: 0, conStock: 0, sinPeso: 0 }, depositos: [], lineas: [], marcas: [] }
const NO_HAY_SENAL = /no hay señal|sin conexión/i
beforeEach(() => onlineManager.setOnline(false))
afterEach(() => { act(() => onlineManager.setOnline(true)) })
const volverLaSenal = () => act(async () => { onlineManager.setOnline(true) })

function conUsuario(conCantidades: boolean) {
  useAuthStore.setState({
    user: {
      id: 'u1', username: 'u', roles: ['Vendedor'] as never,
      permissions: ['MOD_CATALOGO', 'MOD_STOCK', ...(conCantidades ? ['CAP_VER_CANTIDADES_STOCK'] : [])].map((module) => ({ module, canRead: true })) as never,
    },
  })
}
function pintar(ui: React.ReactElement) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } })
  render(<QueryClientProvider client={qc}>{ui}</QueryClientProvider>)
}

beforeEach(() => {
  api.get.mockReset().mockImplementation(async (url: string) => (url.startsWith('/api/v1/Stocks/resumen') ? RESUMEN : url.includes('/variantes') || url.includes('/Categorias') ? [] : vacia))
  api.post.mockReset().mockResolvedValue([])
  conUsuario(true)
})

it('Catálogo: sin señal y sin nada guardado lo dice, y carga solo cuando vuelve', async () => {
  pintar(<CatalogoScreen />)
  expect(await screen.findByRole('header', { name: 'No pudimos cargar el catálogo' })).toBeTruthy()
  expect(screen.getByText(NO_HAY_SENAL)).toBeTruthy()
  expect(screen.getByRole('button', { name: 'Reintentar' })).toBeTruthy()
  expect(screen.queryByText('No hay productos que coincidan con la búsqueda.')).toBeNull()

  await volverLaSenal()
  expect(await screen.findByRole('header', { name: 'No hay productos que coincidan con la búsqueda.' })).toBeTruthy()
})

it('Catálogo: una búsqueda sin resultados con señal sigue diciendo que no hay, sin hablar de señal', async () => {
  await volverLaSenal()
  pintar(<CatalogoScreen />)
  await userEvent.type(await screen.findByLabelText('Buscar por código o nombre'), 'zzz')
  expect(await screen.findByRole('header', { name: 'No hay productos que coincidan con la búsqueda.' })).toBeTruthy()
  expect(screen.queryByText(NO_HAY_SENAL)).toBeNull()
})

it('Stock con cantidades: sin señal lo dice, sin totales cargando para siempre', async () => {
  pintar(<StockScreen />)
  expect(await screen.findByRole('header', { name: 'No pudimos cargar el stock' })).toBeTruthy()
  expect(screen.getByText(NO_HAY_SENAL)).toBeTruthy()
  expect(screen.queryByTestId('totales-cargando')).toBeNull()
})

it('Stock sin cantidades: sin señal lo dice', async () => {
  conUsuario(false)
  pintar(<StockScreen />)
  expect(await screen.findByRole('header', { name: 'No pudimos cargar el stock' })).toBeTruthy()
  expect(screen.getByText(NO_HAY_SENAL)).toBeTruthy()
})

it('Fragancias de la línea: sin señal no dice que no hay aromas', async () => {
  pintar(<FraganciasDeLinea linea={{ productoId: 'p1', producto: 'Aromatizante' } as never} onAbrirDetalle={jest.fn()} />)
  expect(await screen.findByText(NO_HAY_SENAL)).toBeTruthy()
  expect(screen.queryByText('Esta línea todavía no tiene aromas generados.')).toBeNull()
})

it('Historial de stock: sin señal no dice que no hay movimientos', async () => {
  pintar(<MovimientosDeStock visible onCerrar={jest.fn()} productoId="p1" producto="Kaiak" />)
  expect(await screen.findByRole('header', { name: 'No pudimos cargar el historial' })).toBeTruthy()
  expect(screen.queryByText('Todavía no hay movimientos de este producto.')).toBeNull()
})
