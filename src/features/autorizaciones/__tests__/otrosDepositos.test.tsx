/**
 * S20: si en el depósito elegido no hay ventas por autorizar y en otro sí, la bandeja lo dice ("Hay 3 en Chaves")
 * con un botón para pasarse. Cliente HTTP real; solo `fetch` es falso y contesta según el depósito que viaja.
 */
import React from 'react'
import { FlatList } from 'react-native'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native'
import { ENCABEZADO_DEPOSITO_SESION } from '@/core/api/depositoSesion'
import { useAuthStore } from '@/core/auth/store/auth.store'
import { conTema } from '@/core/ui/fw/__testing__/tema'
import { elegirDepositoDeSesion, limpiarDepositoDeSesion } from '@/features/deposito-sesion'
import { BandejaAutorizaciones } from '../components/BandejaAutorizaciones'

jest.mock('@/core/query/persistConfig', () => ({ mmkvPersister: { removeClient: jest.fn() } }))
jest.mock('expo-router', () => ({ useRouter: () => ({ push: jest.fn() }) }))
jest.mock('expo-router/react-navigation', () => ({ useNavigation: () => ({ dispatch: jest.fn() }), DrawerActions: { openDrawer: jest.fn() } }))
let mockAncho = 390
jest.mock('@/libs/useResponsive', () => ({ useResponsive: () => ({ width: mockAncho, isTablet: mockAncho >= 600, isTabletLandscape: mockAncho >= 1000, isLarge: false }) }))

const CENTRAL = '11111111-1111-4111-8111-111111111111'
const CHAVES = '22222222-2222-4222-8222-222222222222'
const NORTE = '33333333-3333-4333-8333-333333333333'
const RUTA_OTROS = '/api/v1/Ventas/pendientes-autorizacion/otros-depositos'
const VENTA = (id: string) => ({
  id, clienteId: `c-${id}`, clienteDisplayName: `Cliente ${id}`, vendedorId: 'v1', vendedorNombre: 'Vendedor',
  totalAmount: 1000, totalCurrency: 'ARS', fechaPendiente: '2026-10-11T10:00:00Z', motivoPendienteAutorizacion: 4,
})

const mockFetch = jest.fn()
const pedidosDeOtros = () => mockFetch.mock.calls.filter(([u]) => String(u).endsWith(RUTA_OTROS)).length
const responder = (body: unknown, status = 200) => Promise.resolve({ ok: status < 400, status, json: () => Promise.resolve(body) })
let ventas: Record<string, unknown[]>
let otros: () => Promise<unknown>

/**
 * Depósitos por los que se preguntó "cuántas hay en los otros". Se mira la caché: al cambiar de depósito se vuelve a
 * pedir todo lo activo, y ese pedido ya viaja con el encabezado nuevo aunque sea el del anterior.
 */
const preguntadoPor = (deposito: string) => cliente.getQueryCache().getAll()
  .some((q) => q.queryKey.includes('otros-depositos') && q.queryKey.includes(deposito) && (q.state.dataUpdatedAt > 0 || q.state.fetchStatus !== 'idle'))

let cliente: QueryClient
const pintar = () => render(
  <QueryClientProvider client={(cliente = new QueryClient({ defaultOptions: { queries: { retry: false } } }))}>
    <BandejaAutorizaciones rutaDetalle={(id) => `/detalle/${id}`} detalle={() => <></>} />
  </QueryClientProvider>,
)

const usuario = (extra: string[] = ['CAP_VER_TODOS_LOS_DEPOSITOS']) => useAuthStore.setState({
  user: { id: 'u1', username: 'ana', roles: [], depositoId: CENTRAL, permissions: ['MOD_VENTAS', 'CAP_AUTORIZAR_VENTA', ...extra].map((module) => ({ module, canRead: true, canUpdate: true })) },
} as never)

beforeEach(() => {
  mockAncho = 390
  limpiarDepositoDeSesion()
  usuario()
  elegirDepositoDeSesion('u1', CENTRAL)
  ventas = { [CENTRAL]: [], [CHAVES]: [VENTA('de-chaves')] }
  otros = () => responder([{ depositoId: CHAVES, depositoNombre: 'Chaves', cantidad: 3 }, { depositoId: NORTE, depositoNombre: 'Norte', cantidad: 1 }])
  mockFetch.mockReset().mockImplementation((url: string, init: RequestInit) => {
    const dep = new Headers(init.headers).get(ENCABEZADO_DEPOSITO_SESION) ?? ''
    if (url.endsWith(RUTA_OTROS)) return dep === CENTRAL ? otros() : responder([])
    return responder(url.endsWith('/api/v1/Ventas/pendientes-autorizacion') ? (ventas[dep] ?? []) : [])
  })
  global.fetch = mockFetch as unknown as typeof fetch
})

describe.each(['light', 'dark'] as const)('Autorizaciones en otros depósitos (%s)', (tema) => {
  beforeEach(() => conTema(tema))

  it.each([390, 1280])('con la bandeja vacía dice cuántas hay en cada otro depósito y deja pasarse (%i px)', async (ancho) => {
    mockAncho = ancho
    pintar()

    expect(await screen.findByText('Hay 3 en Chaves')).toBeTruthy()
    expect(screen.getByText('Hay 1 en Norte')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Ir a Norte' })).toBeTruthy()

    fireEvent.press(screen.getByRole('button', { name: 'Ir a Chaves' }))

    expect(await screen.findByText('Cliente de-chaves')).toBeTruthy()
    expect(screen.queryByText(/^Hay \d/)).toBeNull()
    // En Chaves hay ventas: mientras carga su bandeja no se pregunta por otros.
    expect(preguntadoPor(CHAVES)).toBe(false)
  })
})

describe('Autorizaciones: cuándo no se menciona otro depósito', () => {
  it('con ventas en el elegido ni siquiera se pregunta', async () => {
    ventas[CENTRAL] = [VENTA('de-central')]
    pintar()
    await screen.findByText('Cliente de-central')
    expect(pedidosDeOtros()).toBe(0)
    expect(screen.queryByText(/^Hay \d/)).toBeNull()
  })

  it('al deslizar para actualizar también se vuelve a preguntar por los otros', async () => {
    pintar()
    await screen.findByText('Hay 3 en Chaves')
    otros = () => responder([{ depositoId: CHAVES, depositoNombre: 'Chaves', cantidad: 5 }])

    await act(async () => { screen.UNSAFE_getByType(FlatList).props.onRefresh() })

    expect(await screen.findByText('Hay 5 en Chaves')).toBeTruthy()
  })

  it.each([404, 500])('si el pedido falla (%i) queda el vacío de siempre, sin error', async (status) => {
    otros = () => responder({ message: 'Falló' }, status)
    pintar()
    expect(await screen.findByRole('header', { name: 'No hay ventas por autorizar.' })).toBeTruthy()
    await waitFor(() => expect(pedidosDeOtros()).toBe(1))
    await new Promise((r) => setTimeout(r, 50))
    expect(screen.queryByText('Falló')).toBeNull()
    expect(screen.queryByText(/^Hay \d/)).toBeNull()
    expect(screen.getByRole('header', { name: 'No hay ventas por autorizar.' })).toBeTruthy()
  })

  it.each([['con "Todos"', null], ['sin ver todos los depósitos', CENTRAL]] as const)('%s no se pregunta', async (_caso, eleccion) => {
    if (eleccion) usuario([])
    elegirDepositoDeSesion('u1', eleccion)
    pintar()
    await screen.findByRole('header', { name: 'No hay ventas por autorizar.' })
    expect(pedidosDeOtros()).toBe(0)
  })
})
