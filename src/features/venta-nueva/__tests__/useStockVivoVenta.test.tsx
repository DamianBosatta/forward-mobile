import React from 'react'
import { AppState } from 'react-native'
import { act, renderHook } from '@testing-library/react-native'
import { QueryClient, QueryClientProvider, QueryObserver } from '@tanstack/react-query'
import { DEPOSITO_CENTRAL_ID } from '@/core/constants/depositos'
import { crearGestorStock, type ConexionStock, type GestorStock, type OyenteStock, type MensajeStock } from '@/core/realtime/stockEnVivo'
import { claveCatalogo } from '../hooks/useCatalogoVenta'
import { useStockVivoVenta } from '../hooks/useStockVivoVenta'
import { producto } from '../__testing__/producto'
import type { LineaCarrito } from '../lib/carrito'

jest.mock('@/core/utils/logger', () => ({ logger: { warn: jest.fn(), info: jest.fn(), error: jest.fn() } }))

function gestorFalso() {
  const g = { oyente: null as OyenteStock | null, ids: [] as string[] }
  const gestor = {
    suscribir: jest.fn((ids: string[], o: OyenteStock) => { g.oyente = o; g.ids = ids; return jest.fn() }),
    reintentar: jest.fn(),
    enVivo: () => false,
  } as unknown as GestorStock
  return { g, gestor }
}

let qc: QueryClient
const wrapper = ({ children }: { children: React.ReactNode }) => <QueryClientProvider client={qc}>{children}</QueryClientProvider>
const linea = (id: string, cantidad: number, nombre = 'Producto X'): LineaCarrito => ({ productoId: id, producto: producto({ id, nombre }), cantidad, descuentoPct: 0 })

beforeEach(() => {
  qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  qc.setQueryData(claveCatalogo(DEPOSITO_CENTRAL_ID), { items: [producto({ id: 'p1', disponible: 9 }), producto({ id: 'p2', disponible: 4 })], truncado: false })
})

describe('useStockVivoVenta (S1, S2)', () => {
  it('se une al depósito de la venta', () => {
    const { g, gestor } = gestorFalso()
    renderHook(() => useStockVivoVenta([linea('p1', 5)], gestor), { wrapper })
    expect(g.ids).toEqual([DEPOSITO_CENTRAL_ID])
  })

  it('una línea cuyo producto cambió queda marcada con su aviso; las demás no', () => {
    const { g, gestor } = gestorFalso()
    const lineas = [linea('p1', 5), linea('p2', 1, 'Otro')]
    const { result } = renderHook(() => useStockVivoVenta(lineas, gestor), { wrapper })
    act(() => g.oyente!.alCambio({ depositoId: DEPOSITO_CENTRAL_ID, productos: [{ productoId: 'p1', estado: 'EnAlerta', disponible: 3, stockMinimo: 10 }] }))
    expect(result.current.avisos).toEqual({ p1: 'Quedan 3 de Producto X (cargaste 5)' })
  })

  it('el aviso sigue a la cantidad de la línea y se va si ya alcanza', () => {
    const { g, gestor } = gestorFalso()
    let lineas = [linea('p1', 5)]
    const { result, rerender } = renderHook(() => useStockVivoVenta(lineas, gestor), { wrapper })
    act(() => g.oyente!.alCambio({ depositoId: 'd', productos: [{ productoId: 'p1', estado: 'SinStock', disponible: 0, stockMinimo: 10 }] }))
    expect(result.current.avisos.p1).toMatch(/sin stock/)
    act(() => g.oyente!.alCambio({ depositoId: 'd', productos: [{ productoId: 'p1', estado: 'ConStock', disponible: 80, stockMinimo: 10 }] }))
    lineas = [linea('p1', 6)]
    rerender({})
    expect(result.current.avisos).toEqual({})
  })

  it('un producto que no está en las líneas no genera aviso', () => {
    const { g, gestor } = gestorFalso()
    const lineas = [linea('p1', 5)]
    const { result } = renderHook(() => useStockVivoVenta(lineas, gestor), { wrapper })
    act(() => g.oyente!.alCambio({ depositoId: 'd', productos: [{ productoId: 'p2', estado: 'SinStock' }] }))
    expect(result.current.avisos).toEqual({})
  })

  it('con cantidades actualiza el disponible de esa fila del catálogo sin volver a pedirlo', () => {
    const { g, gestor } = gestorFalso()
    const lineas = [linea('p1', 5)]
    renderHook(() => useStockVivoVenta(lineas, gestor), { wrapper })
    act(() => g.oyente!.alCambio({ depositoId: 'd', productos: [{ productoId: 'p1', estado: 'EnAlerta', disponible: 3, stockMinimo: 10 }] }))
    const d = qc.getQueryData<{ items: { id: string; disponible: number }[] }>(claveCatalogo(DEPOSITO_CENTRAL_ID))!
    expect(d.items.find((p) => p.id === 'p1')!.disponible).toBe(3)
    expect(qc.getQueryState(claveCatalogo(DEPOSITO_CENTRAL_ID))!.isInvalidated).toBe(false)
  })

  // MP-01: quien no ve cantidades recibe solo el estado; el catálogo completo (hasta 20 páginas de 1000) no se baja de nuevo.
  describe('MP-01: aviso sin cantidades (SoloEstado)', () => {
    const observarCatalogo = () => {
      const pedidos = jest.fn().mockResolvedValue({ items: [], truncado: false })
      const observador = new QueryObserver(qc, { queryKey: claveCatalogo(DEPOSITO_CENTRAL_ID), queryFn: pedidos, staleTime: Infinity })
      const baja = observador.subscribe(() => undefined)
      return { pedidos, baja }
    }
    const filas = () => qc.getQueryData<{ items: { id: string; puedeVenderse: boolean; disponible: number }[] }>(claveCatalogo(DEPOSITO_CENTRAL_ID))!.items

    it('no vuelve a pedir el catálogo: parchea la fila de ese producto', async () => {
      const { g, gestor } = gestorFalso()
      const { pedidos, baja } = observarCatalogo()
      renderHook(() => useStockVivoVenta([linea('p1', 5)], gestor), { wrapper })
      act(() => g.oyente!.alCambio({ depositoId: 'd', productos: [{ productoId: 'p1', estado: 'SinStock' }] }))
      await act(async () => { await Promise.resolve() })
      expect(pedidos).not.toHaveBeenCalled()
      expect(qc.getQueryState(claveCatalogo(DEPOSITO_CENTRAL_ID))!.isInvalidated).toBe(false)
      baja()
    })

    it('SinStock deja la fila sin disponibilidad y ConStock la vuelve a dejar vender; las otras filas no cambian', () => {
      const { g, gestor } = gestorFalso()
      const antes = filas()
      renderHook(() => useStockVivoVenta([linea('p1', 5)], gestor), { wrapper })
      act(() => g.oyente!.alCambio({ depositoId: 'd', productos: [{ productoId: 'p1', estado: 'SinStock' }] }))
      expect(filas().find((p) => p.id === 'p1')!.puedeVenderse).toBe(false)
      expect(filas().find((p) => p.id === 'p2')).toBe(antes.find((p) => p.id === 'p2'))
      act(() => g.oyente!.alCambio({ depositoId: 'd', productos: [{ productoId: 'p1', estado: 'EnAlerta' }] }))
      expect(filas().find((p) => p.id === 'p1')!.puedeVenderse).toBe(true)
    })

    it('sin números no inventa un disponible: el de la fila queda como estaba', () => {
      const { g, gestor } = gestorFalso()
      renderHook(() => useStockVivoVenta([linea('p1', 5)], gestor), { wrapper })
      act(() => g.oyente!.alCambio({ depositoId: 'd', productos: [{ productoId: 'p1', estado: 'SinStock' }] }))
      expect(filas().find((p) => p.id === 'p1')!.disponible).toBe(9)
    })

    it('un aviso que mezcla filas con y sin cantidades parchea cada una con lo que trae', () => {
      const { g, gestor } = gestorFalso()
      renderHook(() => useStockVivoVenta([linea('p1', 5)], gestor), { wrapper })
      act(() => g.oyente!.alCambio({ depositoId: 'd', productos: [{ productoId: 'p1', estado: 'EnAlerta', disponible: 2, stockMinimo: 5 }, { productoId: 'p2', estado: 'SinStock' }] }))
      expect(filas().find((p) => p.id === 'p1')!.disponible).toBe(2)
      expect(filas().find((p) => p.id === 'p2')!.puedeVenderse).toBe(false)
    })
  })

  describe('MP-01: al (re)conectar', () => {
    it('descarta los avisos viejos y no baja de nuevo un catálogo que sigue fresco', async () => {
      const { g, gestor } = gestorFalso()
      const pedidos = jest.fn().mockResolvedValue({ items: [], truncado: false })
      const baja = new QueryObserver(qc, { queryKey: claveCatalogo(DEPOSITO_CENTRAL_ID), queryFn: pedidos, staleTime: 60_000 }).subscribe(() => undefined)
      const { result } = renderHook(() => useStockVivoVenta([linea('p1', 5)], gestor), { wrapper })
      act(() => g.oyente!.alCambio({ depositoId: 'd', productos: [{ productoId: 'p1', estado: 'SinStock' }] }))
      expect(result.current.avisos.p1).toBeDefined()
      act(() => g.oyente!.alConectar())
      await act(async () => { await Promise.resolve() })
      expect(result.current.avisos).toEqual({})
      expect(pedidos).not.toHaveBeenCalled()
      baja()
    })

    it('si el catálogo ya venció, lo vuelve a pedir (pudo perderse algún aviso)', async () => {
      const { g, gestor } = gestorFalso()
      const pedidos = jest.fn().mockResolvedValue({ items: [], truncado: false })
      const baja = new QueryObserver(qc, { queryKey: claveCatalogo(DEPOSITO_CENTRAL_ID), queryFn: pedidos, staleTime: 0 }).subscribe(() => undefined)
      pedidos.mockClear()
      renderHook(() => useStockVivoVenta([linea('p1', 5)], gestor), { wrapper })
      act(() => g.oyente!.alConectar())
      await act(async () => { await Promise.resolve() })
      expect(pedidos).toHaveBeenCalledTimes(1)
      baja()
    })
  })

  it('informa si hay conexión', () => {
    const { g, gestor } = gestorFalso()
    const { result } = renderHook(() => useStockVivoVenta([], gestor), { wrapper })
    expect(result.current.enVivo).toBe(false)
    act(() => g.oyente!.alEstado(true))
    expect(result.current.enVivo).toBe(true)
  })
  it('pasa el estado de la conexión (arranca "conectando")', () => {
    const { g, gestor } = gestorFalso()
    const { result } = renderHook(() => useStockVivoVenta([], gestor), { wrapper })
    expect(result.current.conexion).toBe('conectando')
    act(() => g.oyente!.alConexion!('sinConexion'))
    expect(result.current.conexion).toBe('sinConexion')
  })

  describe('stock de otro depósito', () => {
    function conGestorReal() {
      let cambio!: (m: MensajeStock) => void
      const c = {
        start: jest.fn().mockResolvedValue(undefined),
        stop: jest.fn().mockResolvedValue(undefined),
        invoke: jest.fn().mockResolvedValue(true),
        on: jest.fn((e: string, cb: (m: MensajeStock) => void) => { if (e === 'StockCambio') cambio = cb }),
        onreconnecting: jest.fn(),
        onreconnected: jest.fn(),
        onclose: jest.fn(),
      }
      const gestor = crearGestorStock(() => c as unknown as ConexionStock, () => () => undefined)
      return { gestor, emitir: (m: MensajeStock) => cambio(m) }
    }
    const disponible = (id: string) => (qc.getQueryData(claveCatalogo(DEPOSITO_CENTRAL_ID)) as { items: Array<{ id: string; disponible?: number }> }).items.find((p) => p.id === id)?.disponible

    beforeEach(() => { (AppState as unknown as { currentState: string }).currentState = 'active' })

    it('un aviso de otro depósito no toca el catálogo; uno del depósito de la venta sí', async () => {
      const { gestor, emitir } = conGestorReal()
      renderHook(() => useStockVivoVenta([linea('p1', 5)], gestor), { wrapper })
      await act(async () => { await new Promise<void>((r) => setImmediate(r)) })
      act(() => emitir({ depositoId: 'otro-deposito', productos: [{ productoId: 'p1', estado: 'ConStock', disponible: 8 }] }))
      expect(disponible('p1')).toBe(9)
      act(() => emitir({ depositoId: DEPOSITO_CENTRAL_ID, productos: [{ productoId: 'p1', estado: 'EnAlerta', disponible: 2 }] }))
      expect(disponible('p1')).toBe(2)
    })
  })
})
