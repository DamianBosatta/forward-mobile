import React from 'react'
import { act, renderHook, waitFor } from '@testing-library/react-native'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { useAuthStore } from '@/features/auth/store/auth.store'
import { useIniciarBorradorVenta } from '@/libs/api-client/ventas'
import { borrarCarritoSinBorrador, leerCarritoSinBorrador, useBorradorVenta } from '../hooks/useBorradorVenta'
import { aAutoguardado, type AutoguardadoVenta } from '../lib/payload'

const mockDescartar = jest.fn(async (_id: string) => undefined)
jest.mock('@/libs/api-client/ventas', () => ({
  guardarBorradorVenta: jest.fn(),
  servidorGuardaElTipo: jest.fn(async () => false),
  useDescartarBorradorVenta: () => ({ mutateAsync: mockDescartar }),
  useIniciarBorradorVenta: jest.fn(),
  ventasKeys: { detail: (id: string) => ['ventas', id] },
}))
/** El borrador releído antes de borrarlo: como nació, vacío y en su primera versión. */
jest.mock('@/core/api/client', () => ({
  ...jest.requireActual('@/core/api/client'),
  api: { get: async () => ({ venta: { version: 1 }, detalles: [] }) },
}))
jest.mock('../hooks/useAutoguardado', () => ({ useAutoguardado: () => ({ estado: 'guardado', cerrar: jest.fn(), esperarEnVuelo: async () => undefined }) }))
jest.mock('../hooks/useDepositoDeVenta', () => ({ useDepositoDeVenta: () => 'dep-1' }))

const iniciar = useIniciarBorradorVenta as jest.Mock
let qc: QueryClient
const wrapper = ({ children }: { children: React.ReactNode }) => <QueryClientProvider client={qc}>{children}</QueryClientProvider>

const conItems = (...ids: string[]): AutoguardadoVenta => ({
  ...aAutoguardado([]),
  items: ids.map((productoId) => ({ productoId, cantidad: 2, descuentoPorcentaje: 0 })),
})
const sesion = (id: string) => useAuthStore.setState({ user: { id, roles: [], permissions: [] } as never })

/** Sin señal la creación del borrador queda en pausa: la promesa no se resuelve hasta que la prueba lo dice. */
function sinSenal() {
  let crear: (r: { ventaId: string; version: number }) => void = () => {}
  const mutateAsync = jest.fn(() => new Promise<{ ventaId: string; version: number }>((r) => { crear = r }))
  iniciar.mockReturnValue({ mutateAsync, isPending: true })
  return { volvioLaSenal: (ventaId = 'v1') => crear({ ventaId, version: 1 }) }
}

function montar(inicial: AutoguardadoVenta = aAutoguardado([])) {
  return renderHook(({ v }: { v: AutoguardadoVenta }) => useBorradorVenta(v), { wrapper, initialProps: { v: inicial } })
}

beforeEach(() => {
  qc = new QueryClient()
  sesion('u1')
  mockDescartar.mockClear()
  borrarCarritoSinBorrador()
})

describe('carrito armado sin señal antes de que exista el borrador (MR-02)', () => {
  it('mientras el borrador no se pudo crear, el carrito se guarda en el teléfono por usuario', async () => {
    sinSenal()
    const r = montar()
    act(() => { void r.result.current.crear('cli-1', 'Pedido') })
    r.rerender({ v: conItems('p1', 'p2') })

    expect(leerCarritoSinBorrador()).toMatchObject({
      clienteId: 'cli-1', tipoOperacion: 'Pedido', depositoId: 'dep-1', valores: conItems('p1', 'p2'),
    })
    sesion('u2')
    expect(leerCarritoSinBorrador()).toBeNull()
  })

  it('cuando el borrador se crea, lo guardado se borra: desde ahí lo lleva el autoguardado', async () => {
    const red = sinSenal()
    const r = montar()
    act(() => { void r.result.current.crear('cli-1', 'Presupuesto') })
    r.rerender({ v: conItems('p1') })
    expect(leerCarritoSinBorrador()).not.toBeNull()

    await act(async () => { red.volvioLaSenal() })

    await waitFor(() => expect(r.result.current.borrador?.id).toBe('v1'))
    expect(leerCarritoSinBorrador()).toBeNull()
  })

  it('empezar otra venta (vacía) sin señal no pisa lo guardado de antes: sigue ahí hasta que la venta nueva tenga algo', async () => {
    sinSenal()
    const antes = montar()
    act(() => { void antes.result.current.crear('cli-1', 'Pedido') })
    antes.rerender({ v: conItems('p1') })
    antes.unmount()

    const despues = montar()
    act(() => { void despues.result.current.crear('cli-2', 'Pedido') })
    expect(leerCarritoSinBorrador()).toMatchObject({ clienteId: 'cli-1', valores: conItems('p1') })
    despues.rerender({ v: conItems('p9') })
    expect(leerCarritoSinBorrador()).toMatchObject({ clienteId: 'cli-2', valores: conItems('p9') })
  })

  it('salir de esa otra venta sin haber cargado productos tampoco borra lo guardado de antes (S5, S7)', async () => {
    const red = sinSenal()
    const antes = montar()
    act(() => { void antes.result.current.crear('cli-1', 'Pedido') })
    antes.rerender({ v: conItems('p1') })
    antes.unmount()

    const despues = montar()
    act(() => { void despues.result.current.crear('cli-2', 'Pedido') })
    act(() => despues.result.current.soltarVacio())
    expect(leerCarritoSinBorrador()).toMatchObject({ clienteId: 'cli-1', valores: conItems('p1') })

    // El borrador vacío que nace tarde se descarta y lo guardado sigue.
    await act(async () => { red.volvioLaSenal('tarde') })
    expect(mockDescartar).toHaveBeenCalledWith('tarde')
    expect(leerCarritoSinBorrador()).toMatchObject({ clienteId: 'cli-1', valores: conItems('p1') })
  })

  it('una venta duplicada (el carrito ya lleno al crear) se guarda enseguida', () => {
    sinSenal()
    const r = montar(conItems('p9'))
    act(() => { void r.result.current.crear('cli-1', 'Pedido') })

    expect(leerCarritoSinBorrador()?.valores).toEqual(conItems('p9'))
  })

  it('la pantalla se cierra antes de que nazca el borrador: el vacío que llega tarde se descarta y el carrito guardado sigue (S2)', async () => {
    const red = sinSenal()
    const r = montar()
    act(() => { void r.result.current.crear('cli-1', 'Pedido') })
    r.rerender({ v: conItems('p1') })
    r.unmount()

    await act(async () => { red.volvioLaSenal('tarde') })

    expect(mockDescartar).toHaveBeenCalledTimes(1)
    expect(mockDescartar).toHaveBeenCalledWith('tarde')
    expect(leerCarritoSinBorrador()).toMatchObject({ clienteId: 'cli-1', valores: conItems('p1') })
  })

  it('al vaciar el carrito o al descartar, lo guardado se borra', async () => {
    sinSenal()
    const r = montar()
    act(() => { void r.result.current.crear('cli-1', 'Pedido') })
    r.rerender({ v: conItems('p1') })
    r.rerender({ v: aAutoguardado([]) })
    expect(leerCarritoSinBorrador()).toBeNull()

    r.rerender({ v: conItems('p1') })
    expect(leerCarritoSinBorrador()).not.toBeNull()
    await act(async () => { await r.result.current.descartar() })
    expect(leerCarritoSinBorrador()).toBeNull()
  })

  it('una venta grabada o en la cola sin señal (`cerrar`) borra lo guardado y no lo vuelve a guardar: nunca vuelve como carrito', () => {
    sinSenal()
    const r = montar()
    act(() => { void r.result.current.crear('cli-1', 'Pedido') })
    r.rerender({ v: conItems('p1') })
    expect(leerCarritoSinBorrador()).not.toBeNull()

    act(() => { r.result.current.cerrar() })
    expect(leerCarritoSinBorrador()).toBeNull()
    // El carrito todavía no se vació en la pantalla (o se re-renderiza con lo de antes): no se guarda otra vez.
    r.rerender({ v: conItems('p1', 'p2') })
    expect(leerCarritoSinBorrador()).toBeNull()
  })

  it('sin crear un borrador (editar una venta o retomar uno) no guarda nada', () => {
    sinSenal()
    const r = montar()
    r.rerender({ v: conItems('p1') })
    expect(leerCarritoSinBorrador()).toBeNull()

    act(() => { r.result.current.retomar('v7', 3) })
    r.rerender({ v: conItems('p1', 'p2') })
    expect(leerCarritoSinBorrador()).toBeNull()
  })

  it('lo guardado ilegible no se usa', () => {
    const { storage } = jest.requireActual<typeof import('@/core/utils/storage')>('@/core/utils/storage')
    storage.set('venta-nueva:carrito-sin-borrador:u1', '{"clienteId":5}')
    expect(leerCarritoSinBorrador()).toBeNull()
  })
})
