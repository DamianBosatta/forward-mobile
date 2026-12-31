import React from 'react'
import { FlatList } from 'react-native'
import { act, fireEvent, screen, userEvent, waitFor, within } from '@testing-library/react-native'
import ClientesScreen from '../../../../app/(tabs)/socios/index'
import { api } from '@/core/api/client'
import { olvidarFiltros, useFiltrosStore } from '@/core/hooks/useFiltroPersistente'
import { conTema, TEMAS } from '@/core/ui/fw/__testing__/tema'
import { clienteDeLista, conPermisos, pagina, renderConQuery } from '../__testing__/ayuda'

jest.mock('@/core/ui/fw/useMenuLeading', () => ({ useMenuLeading: () => undefined }))
jest.mock('expo-router', () => ({
  useRouter: () => ({ push: jest.fn(), back: jest.fn(), replace: jest.fn() }),
  useNavigation: () => ({ dispatch: jest.fn() }),
  useLocalSearchParams: () => ({}),
}))
jest.mock('expo-router/react-navigation', () => ({ DrawerActions: { openDrawer: jest.fn() } }))
jest.mock('@/core/api/client', () => ({ api: { get: jest.fn() }, API_URL: '' }))

const mockAncho = jest.fn(() => 390)
jest.mock('@/libs/useResponsive', () => ({
  useResponsive: () => ({ width: mockAncho(), isLarge: mockAncho() >= 600, isTablet: mockAncho() >= 600 }),
}))

const ORDEN = 'Mayor deuda primero'
const get = api.get as jest.Mock
const urls = () => get.mock.calls.map(([url]) => String(url))
const urlsDeLista = () => urls().filter(u => u.startsWith('/api/v1/socios-comerciales?'))
const pidioResumen = () => urls().includes('/api/v1/deudas/resumen')
const sinDireccion = clienteDeLista({ id: 'c2', razonSocial: 'Sin Calle SRL', direccion: '', nombreFantasia: null, nombreContacto: null, displayName: 'Sin Calle SRL' })

let saldoTotal: number | null
let resumen: () => unknown
let clientes = [clienteDeLista()]
let haySegunda = false

beforeEach(() => {
  jest.clearAllMocks()
  olvidarFiltros()
  mockAncho.mockReturnValue(390)
  saldoTotal = 500000
  clientes = [sinDireccion, clienteDeLista()]
  haySegunda = false
  resumen = () => ({ clientesConDeuda: 3, totalDeudaClientes: 500000, totalDeudaVencidaClientes: 120000, proveedoresConDeuda: 0, totalDeudaProveedores: 0 })
  conPermisos([{ module: 'MOD_CLIENTES', canRead: true }, { module: 'MOD_PAGOS', canRead: true }])
  get.mockImplementation(async (url: string) => {
    if (url === '/api/v1/deudas/resumen') return resumen()
    if (url.startsWith('/api/v1/deudas/')) return { items: [], page: 1, pageSize: 20, totalCount: 0, hasNextPage: false, deudaTotal: 0 }
    if (url.includes('localidades')) return ['La Plata']
    if (url.includes('pageNumber=2')) return { ...pagina([], 2), page: 2, saldoTotal: null }
    return { ...pagina(clientes, 2), hasNextPage: haySegunda, saldoTotal }
  })
})

/** Los títulos de las filas, de arriba hacia abajo. */
const filas = () => screen.getAllByText(/^(Sin Calle SRL|Av\. del Valle 89)$/).map(t => t.props.children)

describe('orden por saldo', () => {
  it('pide la mayor deuda primero y respeta el orden del servidor, también con clientes sin dirección', async () => {
    renderConQuery(<ClientesScreen />)
    await userEvent.press(await screen.findByRole('button', { name: ORDEN }))

    await waitFor(() => expect(urlsDeLista().some(u => u.includes('OrdenarPor=Saldo') && u.includes('Desc=true'))).toBe(true))
    await waitFor(() => expect(filas()).toEqual(['Sin Calle SRL', 'Av. del Valle 89']))
  })

  it('apagado, el orden es el de siempre: por dirección y los sin dirección al final', async () => {
    renderConQuery(<ClientesScreen />)
    await screen.findByRole('button', { name: ORDEN })

    expect(urlsDeLista().every(u => u.includes('OrdenarPor=Direccion') && !u.includes('Desc='))).toBe(true)
    expect(filas()).toEqual(['Av. del Valle 89', 'Sin Calle SRL'])
  })

  it('el chip del orden va primero, así se ve sin correr la fila en un teléfono angosto', async () => {
    renderConQuery(<ClientesScreen />)
    await screen.findByRole('button', { name: ORDEN })
    const fila = screen.getByLabelText('Filtros de la cartera')

    expect(within(fila).getAllByRole('button')[0].props.accessibilityLabel).toBe(ORDEN)
  })

  it('sin ver todos los saldos no se ofrece, ni se aplica una elección guardada', async () => {
    useFiltrosStore.getState().poner('socios.porSaldo', true)
    saldoTotal = null
    renderConQuery(<ClientesScreen />)
    await screen.findByText('Av. del Valle 89')

    expect(screen.queryByRole('button', { name: ORDEN })).toBeNull()
    expect(urlsDeLista().some(u => u.includes('Saldo'))).toBe(false)
  })

  it('la segunda página mantiene el orden y la opción', async () => {
    haySegunda = true
    renderConQuery(<ClientesScreen />)
    await userEvent.press(await screen.findByRole('button', { name: ORDEN }))
    await waitFor(() => expect(urlsDeLista().some(u => u.includes('OrdenarPor=Saldo'))).toBe(true))
    await screen.findByText('Av. del Valle 89')

    act(() => { screen.UNSAFE_getByType(FlatList).props.onEndReached() })

    await waitFor(() => expect(urlsDeLista().some(u => u.includes('pageNumber=2') && u.includes('OrdenarPor=Saldo'))).toBe(true))
    expect(screen.getByRole('button', { name: ORDEN })).toBeTruthy()
  })

  it('en Deudores no se ofrece', async () => {
    renderConQuery(<ClientesScreen />)
    await screen.findByRole('button', { name: ORDEN })
    await userEvent.press(screen.getByRole('button', { name: 'Deudores' }))

    expect(screen.queryByRole('button', { name: ORDEN })).toBeNull()
    expect(screen.queryByText('Total vencido')).toBeNull()
  })
})

describe.each(TEMAS)('lo nuevo de la cartera (%s)', tema => {
  beforeEach(() => conTema(tema))

  it.each([390, 1024])('con MOD_PAGOS ofrece el orden y dice el vencido (ancho %p)', async ancho => {
    mockAncho.mockReturnValue(ancho)
    renderConQuery(<ClientesScreen />)

    expect(await screen.findByText('Total vencido')).toBeTruthy()
    expect(screen.getByText('$ 120.000,00')).toBeTruthy()
    expect(screen.getByRole('button', { name: ORDEN })).toBeTruthy()
  })
})

describe('total vencido', () => {
  it('sin MOD_PAGOS:Read no se pide ni se muestra', async () => {
    conPermisos([{ module: 'MOD_CLIENTES', canRead: true }])
    renderConQuery(<ClientesScreen />)
    await screen.findByText('Av. del Valle 89')

    expect(screen.queryByText('Total vencido')).toBeNull()
    expect(pidioResumen()).toBe(false)
  })

  it.each(['localidad', 'deuda vencida', 'búsqueda'])('con %s no se muestra', async caso => {
    renderConQuery(<ClientesScreen />)
    await screen.findByText('Total vencido')

    if (caso === 'localidad') await userEvent.press(await screen.findByRole('button', { name: 'La Plata' }))
    else if (caso === 'deuda vencida') await userEvent.press(screen.getByRole('button', { name: 'Con deuda vencida' }))
    else fireEvent.changeText(screen.getByLabelText('Buscar cliente'), 'Valle')

    await screen.findByText('2 clientes')
    expect(screen.queryByText('Total vencido')).toBeNull()
  })

  it('con un filtro guardado no se pide', async () => {
    useFiltrosStore.getState().poner('socios.filtros', { conDeudaVencida: true })
    renderConQuery(<ClientesScreen />)
    await screen.findByText('Av. del Valle 89')

    expect(pidioResumen()).toBe(false)
  })

  it.each([
    ['mientras carga', () => new Promise(() => {})],
    ['si falla', () => Promise.reject(new Error('boom'))],
  ])('%s no muestra nada, nunca un cero', async (_caso, respuesta) => {
    resumen = respuesta
    renderConQuery(<ClientesScreen />)
    await screen.findByText('2 clientes')
    await waitFor(() => expect(pidioResumen()).toBe(true))

    expect(screen.queryByText('Total vencido')).toBeNull()
    expect(screen.queryByText('$ 0,00')).toBeNull()
  })
})

it('los filtros que ya existían no cambian el pedido por el orden', async () => {
  renderConQuery(<ClientesScreen />)
  await userEvent.press(await screen.findByRole('button', { name: ORDEN }))
  await userEvent.press(screen.getByRole('button', { name: 'Con deuda vencida' }))

  await waitFor(() => expect(urlsDeLista().some(u => u.includes('conDeudaVencida=true') && u.includes('OrdenarPor=Saldo'))).toBe(true))
})
