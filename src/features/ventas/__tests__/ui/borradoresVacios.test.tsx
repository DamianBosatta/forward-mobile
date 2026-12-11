import React from 'react'
import { Text } from 'react-native'
import { act, render, screen, userEvent, waitFor } from '@testing-library/react-native'
import { onlineManager, QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { guardarBorrador } from '@/core/borradores/almacen'
import { storage } from '@/core/utils/storage'
import { useAuthStore } from '@/features/auth/store/auth.store'
import { cambiarEstado, encolarVenta } from '@/features/venta-sin-senal'
import { CLAVE_VENTA_EN_CURSO, anotarCreacion } from '@/features/venta-nueva/lib/ventaEnCurso'
import { ventasKeys } from '@/libs/api-client/ventas'
import { ListaVentasNueva } from '../../components/ListaVentasNueva'

const mockGet = jest.fn()
const mockPost = jest.fn()
jest.mock('expo-secure-store', () => ({ setItemAsync: jest.fn(), getItemAsync: jest.fn() }))
jest.mock('@/core/api/client', () => ({
  ...jest.requireActual('@/core/api/client'),
  api: { get: (...a: unknown[]) => mockGet(...a), post: (...a: unknown[]) => mockPost(...a) },
}))
jest.mock('expo-router', () => ({ useRouter: () => ({ push: jest.fn(), replace: jest.fn() }) }))
jest.mock('expo-router/react-navigation', () => ({ DrawerActions: { openDrawer: jest.fn() }, useNavigation: () => ({ dispatch: jest.fn() }) }))

const hace = (minutos: number) => new Date(Date.now() - minutos * 60_000).toISOString()
const borrador = (id: string, o: Record<string, unknown> = {}) => ({
  id, version: 1, clienteId: 'c', clienteNombre: `Cliente ${id}`, depositoId: 'd', fechaModificacion: hace(60), cantidadLineas: 0, ...o,
})
/** Lo que tiene el servidor; contesta como él: los 5 más nuevos. */
let enElServidor: ReturnType<typeof borrador>[] = []
const descartados = () => mockPost.mock.calls.map(([u]) => /Ventas\/(.+)\/descartar-borrador$/.exec(String(u))?.[1]).filter(Boolean)
const pedidos = () => mockGet.mock.calls.filter(([u]) => String(u).includes('borradores/mios')).length

async function abrirBorradores(qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })) {
  render(<QueryClientProvider client={qc}><ListaVentasNueva detalle={(id) => <Text>{id}</Text>} /></QueryClientProvider>)
  await userEvent.press(screen.getByRole('radio', { name: 'Borradores' }))
}
const quieto = () => act(async () => { await new Promise((r) => setTimeout(r, 60)) })

beforeEach(() => {
  storage.clearAll()
  useAuthStore.setState({ user: { id: 'u1', roles: ['Vendedor'], permissions: [] } as never })
  mockGet.mockReset().mockImplementation((url: string) =>
    Promise.resolve(url.includes('borradores/mios') ? enElServidor.slice(0, 5) : { items: [], page: 1, pageSize: 20, totalCount: 0, totalPages: 1, hasNextPage: false }))
  mockPost.mockReset().mockImplementation((url: string) => {
    enElServidor = enElServidor.filter((b) => !url.includes(`/${b.id}/`))
    return Promise.resolve(true)
  })
})
afterEach(() => onlineManager.setOnline(true))

describe('Borradores en 0 acumulados (borradores en cero, S6)', () => {
  it('se ocultan y se borran en segundo plano; los que tienen productos quedan (S7)', async () => {
    enElServidor = [borrador('lleno', { cantidadLineas: 2 }), borrador('vacio-1'), borrador('vacio-2')]
    await abrirBorradores()
    expect(await screen.findByText('Cliente lleno')).toBeTruthy()
    expect(screen.queryByText('Cliente vacio-1')).toBeNull()
    expect(screen.queryByText('Cliente vacio-2')).toBeNull()
    await waitFor(() => expect(descartados()).toEqual(['vacio-1', 'vacio-2']))
    await quieto()
    expect(descartados()).toEqual(['vacio-1', 'vacio-2'])
    expect(screen.getByText('Cliente lleno')).toBeTruthy()
  })

  it('el servidor manda 5: al borrar los vacíos aparecen los que tapaban', async () => {
    enElServidor = [...['t1', 't2', 't3', 't4', 't5'].map((id) => borrador(id)), borrador('tapado', { cantidadLineas: 1 }), borrador('t6')]
    await abrirBorradores()
    expect(await screen.findByText('Cliente tapado')).toBeTruthy()
    await waitFor(() => expect([...descartados()].sort()).toEqual(['t1', 't2', 't3', 't4', 't5', 't6']))
  })

  it('el de la venta en curso, uno recién creado y uno de la cola siguen en la lista', async () => {
    guardarBorrador(CLAVE_VENTA_EN_CURSO, { ventaId: 'en-curso', tipo: 'Pedido' })
    encolarVenta('u1', {
      alta: { clienteId: 'c', depositoId: 'd', tipoOperacion: 2, metodoEntrega: 1, entregaInmediata: false, descuentoGeneral: 0, items: [{ productoId: 'p1', cantidad: 1, descuentoPorcentaje: 0 }], claveIdempotencia: 'k1' },
      cliente: {}, visto: { total: 1, precios: {} },
    })
    cambiarEstado('u1', 'k1', { tipo: 'esperando', fase: { paso: 'borradorCreado', ventaId: 'de-la-cola', version: 1, totalServidor: null }, intentos: 0 })
    enElServidor = [borrador('en-curso'), borrador('reciente', { fechaModificacion: hace(5) }), borrador('de-la-cola')]
    await abrirBorradores()
    for (const id of ['en-curso', 'reciente', 'de-la-cola']) expect(await screen.findByText(`Cliente ${id}`)).toBeTruthy()
    await quieto()
    expect(descartados()).toEqual([])
  })

  it('mientras una venta espera que nazca su borrador no se borra ninguno: el servidor puede devolverle uno de estos', async () => {
    const termino = anotarCreacion('c|d|Pedido', () => true)
    enElServidor = [borrador('puede-ser')]
    await abrirBorradores()
    await waitFor(() => expect(pedidos()).toBeGreaterThan(0))
    await quieto()
    termino()
    expect(descartados()).toEqual([])
  })

  it('con la lista guardada en el teléfono y sin señal no se borra nada', async () => {
    enElServidor = [borrador('guardado')]
    onlineManager.setOnline(false)
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    qc.setQueryData(ventasKeys.borradoresMios(), enElServidor)
    await abrirBorradores(qc)
    await quieto()
    expect(screen.queryByText('Cliente guardado')).toBeNull()
    expect(mockPost).not.toHaveBeenCalled()
  })

  it('si el servidor no deja borrarlo, no insiste ni avisa', async () => {
    const { ApiError } = jest.requireActual('@/core/api/client')
    mockPost.mockRejectedValue(new ApiError(400, 'No es un borrador'))
    enElServidor = [borrador('terco')]
    await abrirBorradores()
    await waitFor(() => expect(descartados()).toEqual(['terco']))
    await quieto()
    expect(descartados()).toEqual(['terco'])
    expect(screen.queryByText('Cliente terco')).toBeNull()
  })
})
