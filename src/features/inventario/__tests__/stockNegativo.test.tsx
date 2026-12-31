import React from 'react'
import { act, render, screen, userEvent, waitFor } from '@testing-library/react-native'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import StockScreen from '../../../../app/(tabs)/inventario/stock'
import { useAuthStore } from '@/core/auth/store/auth.store'
import { olvidarFiltros, useFiltrosStore } from '@/core/hooks/useFiltroPersistente'
import { TEMAS, conTema } from '@/core/ui/fw/__testing__/tema'

// Stock opened from the negative stock row of the depot home: real screen and react-query, fake transport and router.

let mockAncho = 390
jest.mock('@/core/ui/fw/useMenuLeading', () => ({ useMenuLeading: () => undefined }))
jest.mock('@/libs/useResponsive', () => ({ useResponsive: () => ({ width: mockAncho }) }))
let mockParams: { negativos?: string } = {}
jest.mock('expo-router', () => ({
  router: { setParams: (p: object) => { mockParams = { ...mockParams, ...p } } },
  useNavigation: () => ({ dispatch: jest.fn() }),
  useLocalSearchParams: () => mockParams,
}))
const mockFocos = new Set<() => unknown>()
jest.mock('expo-router/react-navigation', () => ({
  DrawerActions: { openDrawer: jest.fn() },
  useFocusEffect: (efecto: () => unknown) => { mockFocos.add(efecto) },
}))
jest.mock('@/core/api/client', () => ({ API_URL: 'http://api.test', api: { get: jest.fn(), post: jest.fn() } }))

const { api } = jest.requireMock('@/core/api/client') as { api: { get: jest.Mock } }

const RESUMEN = {
  totales: { filas: 0, articulos: 3, sinStock: 0, enAlerta: 0, conStock: 0, sinPeso: 0, negativos: 3 },
  depositos: [],
  lineas: [],
  marcas: [],
}

function conPermisos(...modulos: string[]) {
  useAuthStore.setState({
    user: { id: 'u1', username: 'u', roles: [] as never, permissions: modulos.map((module) => ({ module, canRead: true })) as never },
  })
}
const PERMITIDO = ['MOD_STOCK', 'CAP_VER_CANTIDADES_STOCK', 'CAP_MOVER_STOCK']

const listados = () => api.get.mock.calls.map(([url]) => url as string).filter((u) => u.startsWith('/api/v1/Stocks?'))
const salirDeLaPantalla = () => act(() => { for (const efecto of [...mockFocos]) (efecto() as (() => void) | undefined)?.() })

function abrir() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } })
  const arbol = () => <QueryClientProvider client={client}><StockScreen /></QueryClientProvider>
  const vista = render(arbol())
  return { volverAPintar: () => vista.rerender(arbol()) }
}

beforeEach(() => {
  mockAncho = 390
  mockParams = {}
  mockFocos.clear()
  olvidarFiltros()
  api.get.mockReset().mockImplementation((url: string) =>
    Promise.resolve(url.startsWith('/api/v1/Stocks/resumen') ? RESUMEN : { items: [], page: 1, pageSize: 20, totalCount: 0, hasNextPage: false }))
  conPermisos(...PERMITIDO)
})
afterEach(() => conTema('light'))

describe.each(TEMAS)('Stock negativo (%s)', (tema) => {
  describe.each([['teléfono', 390], ['tablet', 1194]] as const)('en %s', (_n, ancho) => {
    beforeEach(() => { conTema(tema); mockAncho = ancho })

    it('llegando desde la fila pide solo negativos desde el primer pedido, con el filtro a la vista y su vacío', async () => {
      mockParams = { negativos: 'true' }
      useFiltrosStore.getState().poner('stock.busqueda', 'toalla')
      abrir()

      expect(await screen.findByText('No hay artículos con stock negativo.')).toBeTruthy()
      expect(screen.getByRole('button', { name: 'Filtros (1 activo)' })).toBeTruthy()
      expect(listados().every((u) => u.includes('SoloNegativos=true') && !u.includes('SearchTerm'))).toBe(true)
      expect(mockParams.negativos).toBeUndefined()
    })
  })
})

it('el filtro se saca desde la hoja Filtros y el pedido siguiente ya no lo lleva', async () => {
  mockParams = { negativos: 'true' }
  abrir()
  await userEvent.press(await screen.findByRole('button', { name: 'Filtros (1 activo)' }))
  await userEvent.press(screen.getByRole('checkbox', { name: 'Stock negativo, 3', checked: true }))

  expect(await screen.findByRole('button', { name: 'Filtros' })).toBeTruthy()
  await waitFor(() => expect(listados().at(-1)).not.toContain('SoloNegativos'))
})

it('al salir de la pantalla montada y volver desde el menú ya no está, y la fila lo vuelve a poner', async () => {
  mockParams = { negativos: 'true' }
  const pantalla = abrir()
  await screen.findByRole('button', { name: 'Filtros (1 activo)' })
  pantalla.volverAPintar()

  salirDeLaPantalla()
  pantalla.volverAPintar()
  expect(await screen.findByRole('button', { name: 'Filtros' })).toBeTruthy()

  mockParams = { negativos: 'true' }
  pantalla.volverAPintar()
  expect(await screen.findByRole('button', { name: 'Filtros (1 activo)' })).toBeTruthy()
})

it('ya montada sin filtro, la fila lo pone', async () => {
  const pantalla = abrir()
  await screen.findByRole('button', { name: 'Filtros' })

  mockParams = { negativos: 'true' }
  pantalla.volverAPintar()

  expect(await screen.findByRole('button', { name: 'Filtros (1 activo)' })).toBeTruthy()
  await waitFor(() => expect(listados().at(-1)).toContain('SoloNegativos=true'))
})

it('sin el permiso para mover stock, el parámetro no filtra ni se ofrece el filtro', async () => {
  conPermisos('MOD_STOCK', 'CAP_VER_CANTIDADES_STOCK')
  mockParams = { negativos: 'true' }
  abrir()
  await userEvent.press(await screen.findByRole('button', { name: 'Filtros' }))

  expect(screen.queryByRole('checkbox', { name: /^Stock negativo/ })).toBeNull()
  await waitFor(() => expect(listados().length).toBeGreaterThan(0))
  expect(listados().some((u) => u.includes('SoloNegativos'))).toBe(false)
})

it('quien no ve cantidades no recibe la marca, aunque llegue un físico negativo', async () => {
  conPermisos('MOD_STOCK')
  const fila = { id: 'p1', productoId: 'p1', nombre: 'Toalla', producto: 'Toalla', codigoPropio: 'T1', cantidadActual: -3 }
  api.get.mockImplementation(() => Promise.resolve({ items: [fila], page: 1, pageSize: 20, totalCount: 1, hasNextPage: false }))
  abrir()

  expect(await screen.findByText('Toalla')).toBeTruthy()
  expect(screen.queryByText(/Stock negativo/)).toBeNull()
})
