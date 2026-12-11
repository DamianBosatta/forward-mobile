import React from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, renderHook as renderHookSinCliente, waitFor } from '@testing-library/react-native'
import NetInfo from '@react-native-community/netinfo'
import { api } from '@/core/api/client'
import { useAuthStore } from '@/features/auth/store/auth.store'
import type { AltaVenta } from '@/features/venta-nueva/lib/payload'
import { claveCanonica } from '@/features/venta-nueva/lib/comparar'
import type { BorradorConocido } from '@/features/venta-nueva/lib/descartarSiNoCambio'
import { autoguardadoDesdeVenta } from '@/features/venta-nueva/lib/hidratar'

const mockDisco = new Map<string, string>()
jest.mock('@/core/utils/storage', () => ({
  storage: {
    set: (k: string, v: string) => mockDisco.set(k, v),
    getString: (k: string) => mockDisco.get(k),
    remove: (k: string) => mockDisco.delete(k),
  },
  zustandStorage: { setItem: () => undefined, getItem: () => null, removeItem: () => undefined },
}))
jest.mock('@/core/api/client', () => ({
  ...jest.requireActual('@/core/api/client'),
  api: { get: jest.fn(), post: jest.fn(), put: jest.fn() },
  API_URL: '',
}))
type Oyente = (s: { isConnected: boolean; isInternetReachable: boolean }) => void
const mockOyentes: Oyente[] = []
jest.mock('@react-native-community/netinfo', () => ({
  addEventListener: jest.fn((o: Oyente) => { mockOyentes.push(o); return () => undefined }),
}))

import { encolarVenta, cambiarEstado, leerCola } from '../lib/cola'
import { guardarBorrador, borrarBorrador } from '@/core/borradores/almacen'
import { CLAVE_VENTA_EN_CURSO } from '@/features/venta-nueva/lib/ventaEnCurso'
import { useVentasSinSenal, esperaDeReintento } from '../hooks/useVentasSinSenal'

let qc: QueryClient
const wrapper = ({ children }: { children: React.ReactNode }) => <QueryClientProvider client={qc}>{children}</QueryClientProvider>
const renderHook = <T,>(cb: () => T) => renderHookSinCliente(cb, { wrapper })

const post = api.post as jest.Mock
const get = api.get as jest.Mock
let seq = 0
const alta = (): AltaVenta => ({
  clienteId: 'c1', depositoId: 'd1', tipoOperacion: 2, metodoEntrega: 1, entregaInmediata: false,
  descuentoGeneral: 0, items: [{ productoId: 'p1', cantidad: 6, descuentoPorcentaje: 0 }], claveIdempotencia: `mobile-k${++seq}`,
})
const vista = { estadoResultante: 'Confirmada', requiereAutorizacion: false, motivos: [], rechazos: [], productosSinStock: [], total: 600, lineas: [{ productoId: 'p1', precioBase: 100 }] }
const conexion = (online: boolean) => act(async () => { mockOyentes.forEach((o) => o({ isConnected: online, isInternetReachable: online })) })
/** Deja correr las promesas pendientes (la ronda de envío encadena varias). */
const vaciar = () => act(async () => { for (let i = 0; i < 30; i++) await Promise.resolve() })
/** Con timers reales: deja terminar todo lo pendiente. */
const drenar = () => act(async () => { await new Promise((r) => setImmediate(r)) })
const altas = () => post.mock.calls.filter(([u]) => u === '/api/v1/Ventas')

beforeEach(() => {
  qc = new QueryClient()
  mockDisco.clear()
  mockOyentes.length = 0
  jest.clearAllMocks()
  useAuthStore.setState({ user: { id: 'u1' } as never })
  get.mockResolvedValue({ venta: { codigoPedido: 'A1', estado: 2 } })
})

describe('useVentasSinSenal', () => {
  it('cuando vuelve la señal manda lo que espera, una sola vez aunque lleguen dos avisos juntos', async () => {
    let hayRed = false
    post.mockImplementation(async (url: string) => {
      if (!hayRed) throw new TypeError('Network request failed')
      return url.endsWith('vista-previa') ? vista : { ventaId: 'v1', version: 1, message: '', estado: 2 }
    })
    encolarVenta('u1', { alta: alta(), cliente: { direccion: 'Alem 3669' }, visto: { total: 600, precios: { p1: 100 } } })
    const { result } = renderHook(() => useVentasSinSenal())
    expect(NetInfo.addEventListener).toHaveBeenCalled()
    await drenar()
    expect(post).toHaveBeenCalledTimes(1) // el intento al abrir
    await conexion(false)
    expect(result.current.esperando).toHaveLength(1)
    hayRed = true
    await conexion(true)
    await conexion(true)
    await drenar()
    await waitFor(() => expect(result.current.enviadas).toHaveLength(1))
    expect(altas()).toHaveLength(1)
    expect(result.current.esperando).toHaveLength(0)
  })

  it('después de enviar refresca por la regla central lo que muestran las ventas y el inicio', async () => {
    post.mockImplementation(async (url: string) => (url.endsWith('vista-previa') ? vista : { ventaId: 'v1', version: 1, message: '', estado: 2 }))
    qc.setQueryData(['ventas', 'list'], 1)
    qc.setQueryData(['inicio', 'resumen'], 1)
    qc.setQueryData(['otra-cosa'], 1)
    encolarVenta('u1', { alta: alta(), cliente: {}, visto: { total: 600, precios: { p1: 100 } } })
    renderHook(() => useVentasSinSenal())
    await drenar()
    await waitFor(() => expect(leerCola('u1')[0].estado.tipo).toBe('enviada'))
    const vieja = (k: unknown[]) => qc.getQueryCache().find({ queryKey: k })!.state.isInvalidated
    expect(vieja(['ventas', 'list'])).toBe(true)
    expect(vieja(['inicio', 'resumen'])).toBe(true)
    expect(vieja(['otra-cosa'])).toBe(false)
  })

  it('mientras no hay señal no reintenta; al volver, sí', async () => {
    jest.useFakeTimers()
    try {
      post.mockRejectedValue(new TypeError('Network request failed'))
      encolarVenta('u1', { alta: alta(), cliente: {}, visto: { total: 600, precios: { p1: 100 } } })
      const { result } = renderHook(() => useVentasSinSenal())
      // Al abrir, hasta que NetInfo diga otra cosa, la app se cree con señal (useNetworkStatus) y prueba una vez.
      await vaciar()
      const alAbrir = post.mock.calls.length
      await conexion(false)
      expect(result.current.sinSenal).toBe(true)
      await act(async () => { jest.advanceTimersByTime(esperaDeReintento(5)) })
      expect(post.mock.calls.length).toBe(alAbrir)
      await conexion(true)
      await vaciar()
      expect(post.mock.calls.length).toBe(alAbrir + 1)
    } finally {
      jest.useRealTimers()
    }
  })

  it('muestra lo que se encola mientras la pantalla está abierta', async () => {
    const { result } = renderHook(() => useVentasSinSenal())
    await conexion(false)
    expect(result.current.esperando).toHaveLength(0)
    act(() => { encolarVenta('u1', { alta: alta(), cliente: {}, visto: { total: 600, precios: { p1: 100 } } }) })
    expect(result.current.esperando).toHaveLength(1)
  })

  it('si falla por la red reintenta más tarde, cada vez esperando más (hasta 10 minutos)', async () => {
    jest.useFakeTimers()
    try {
      post.mockRejectedValue(new TypeError('Network request failed'))
      encolarVenta('u1', { alta: alta(), cliente: {}, visto: { total: 600, precios: { p1: 100 } } })
      renderHook(() => useVentasSinSenal())
      await vaciar()
      const tras1 = post.mock.calls.length
      expect(tras1).toBe(1)
      await act(async () => { jest.advanceTimersByTime(esperaDeReintento(1) - 1) })
      expect(post.mock.calls.length).toBe(tras1)
      await act(async () => { jest.advanceTimersByTime(1) })
      expect(post.mock.calls.length).toBe(tras1 + 1)
    } finally {
      jest.useRealTimers()
    }
  })

  it('la espera crece y tiene tope', () => {
    expect(esperaDeReintento(1)).toBe(15_000)
    expect(esperaDeReintento(2)).toBe(30_000)
    expect(esperaDeReintento(3)).toBe(60_000)
    expect(esperaDeReintento(20)).toBe(600_000)
  })

  describe('T5b: arreglos del verificador de T5a', () => {
    it('(a) si cambia el usuario, el reintento pendiente del anterior no manda su cola', async () => {
      jest.useFakeTimers()
      try {
        post.mockRejectedValue(new TypeError('Network request failed'))
        encolarVenta('u1', { alta: alta(), cliente: {}, visto: { total: 600, precios: { p1: 100 } } })
        renderHook(() => useVentasSinSenal())
        await vaciar()
        const tras1 = post.mock.calls.length
        expect(tras1).toBe(1) // falló: quedó un reintento programado de u1
        act(() => { useAuthStore.setState({ user: { id: 'u2' } as never }) })
        await vaciar()
        await act(async () => { jest.advanceTimersByTime(esperaDeReintento(1) * 3) })
        expect(post.mock.calls.length).toBe(tras1)
        expect(leerCola('u1')[0].estado).toMatchObject({ tipo: 'esperando' })
      } finally {
        jest.useRealTimers()
      }
    })

    it('(a) al cerrar sesión no queda ningún reintento corriendo', async () => {
      jest.useFakeTimers()
      try {
        post.mockRejectedValue(new TypeError('Network request failed'))
        encolarVenta('u1', { alta: alta(), cliente: {}, visto: { total: 600, precios: { p1: 100 } } })
        renderHook(() => useVentasSinSenal())
        await vaciar()
        const tras1 = post.mock.calls.length
        act(() => { useAuthStore.setState({ user: null as never }) })
        await vaciar()
        await act(async () => { jest.advanceTimersByTime(esperaDeReintento(1) * 3) })
        expect(post.mock.calls.length).toBe(tras1)
      } finally {
        jest.useRealTimers()
      }
    })

    it('(a) una ronda que termina cuando ya cambió el usuario no deja un reintento nuevo', async () => {
      jest.useFakeTimers()
      try {
        let corte!: () => void
        post.mockImplementation(() => new Promise((_, no) => { corte = () => no(new TypeError('Network request failed')) }))
        encolarVenta('u1', { alta: alta(), cliente: {}, visto: { total: 600, precios: { p1: 100 } } })
        renderHook(() => useVentasSinSenal())
        await vaciar()
        act(() => { useAuthStore.setState({ user: { id: 'u2' } as never }) })
        await act(async () => { corte() })
        await vaciar()
        const tras = post.mock.calls.length
        await act(async () => { jest.advanceTimersByTime(esperaDeReintento(1) * 3) })
        expect(post.mock.calls.length).toBe(tras)
      } finally {
        jest.useRealTimers()
      }
    })

    describe('(d) limpieza de las que quedaron en Borradores', () => {
      const enBorradores = (ventaId: string) => {
        const v = encolarVenta('u1', { alta: alta(), cliente: {}, visto: { total: 600, precios: { p1: 100 } } })
        cambiarEstado('u1', v.clave, { tipo: 'enBorradores', ventaId, totalServidor: 600 })
      }
      const mios = (r: () => unknown) => get.mockImplementation(async (u: string) => {
        if (u === '/api/v1/Ventas/borradores/mios') return r()
        return { venta: { codigoPedido: 'A1', estado: 2 } }
      })

      it('el borrador que el vendedor confirmó o descartó (ya no está en sus borradores) sale de Para revisar', async () => {
        enBorradores('b1')
        mios(() => [])
        const { result } = renderHook(() => useVentasSinSenal())
        await waitFor(() => expect(result.current.paraRevisar).toHaveLength(0))
        expect(leerCola('u1')).toHaveLength(0)
      })

      it('el borrador que sigue vigente se queda', async () => {
        enBorradores('b1')
        mios(() => [{ id: 'b1' }])
        const { result } = renderHook(() => useVentasSinSenal())
        await vaciar()
        expect(result.current.paraRevisar).toHaveLength(1)
      })

      it('si no se pudo leer la lista, no saca nada', async () => {
        enBorradores('b1')
        mios(() => { throw new TypeError('Network request failed') })
        const { result } = renderHook(() => useVentasSinSenal())
        await vaciar()
        expect(result.current.paraRevisar).toHaveLength(1)
      })
    })
  })
})

describe('S4: el borrador de una venta hecha sin señal se borra cuando la venta se grabó', () => {
  const visto = { total: 600, precios: { p1: 100 } }
  /** Lo que el teléfono sabía de b1 al encolar: es como está en el servidor, salvo que la prueba lo cambie. */
  const CONOCIDO: BorradorConocido = { version: 7, sinConfirmar: [] }
  const enCola = (borradorConocido = CONOCIDO) => encolarVenta('u1', { alta: alta(), cliente: {}, visto, yaSeIntento: true, borradorId: 'b1', borradorConocido })
  const linea = (productoId: string, cantidad: number) => ({ id: `i-${productoId}`, productoId, productoNombre: 'Pala', cantidad, precioUnitario: 100, porcentajeDescuentoItem: 0 })
  /** b1 como está en el servidor. */
  let b1: { version: number; detalles: ReturnType<typeof linea>[] }
  const detalleDeB1 = () => ({
    venta: { id: 'b1', clienteId: 'c1', version: b1.version, estado: 1, tipoOperacion: 2, porcentajeDescuento: 0, metodoEntrega: 2, fechaEntrega: null, cargoFleteAmount: 0, observaciones: '' },
    detalles: b1.detalles, bultos: [],
  })
  const releidas = () => get.mock.calls.filter(([u]) => u === '/api/v1/Ventas/b1').length
  let releer: () => Promise<unknown>
  beforeEach(() => {
    b1 = { version: 7, detalles: [linea('p1', 6)] }
    releer = async () => detalleDeB1()
    get.mockImplementation((url: string) => (url === '/api/v1/Ventas/b1' ? releer() : Promise.resolve({ venta: { codigoPedido: 'A1', estado: 2 } })))
  })
  const descartes = () => post.mock.calls.filter(([u]) => String(u).endsWith('/descartar-borrador')).map(([u]) => u)
  const servidor = (responde: { alta: () => Promise<unknown>; descarte?: () => Promise<unknown> }) =>
    post.mockImplementation((url: string) => (url.endsWith('/descartar-borrador') ? (responde.descarte ?? (async () => true))() : responde.alta()))
  const grabada = async () => ({ ventaId: 'v1', version: 1, message: '', estado: 2 })
  const { ApiError } = jest.requireActual('@/core/api/client')

  it('mientras espera no se descarta; al quedar enviada, una sola vez', async () => {
    let hayRed = false
    servidor({ alta: () => (hayRed ? grabada() : Promise.reject(new TypeError('Network request failed'))) })
    enCola()
    renderHook(() => useVentasSinSenal())
    await drenar()
    expect(leerCola('u1')[0].estado.tipo).toBe('esperando')
    expect(descartes()).toEqual([])

    await conexion(false)
    hayRed = true
    await conexion(true)
    await waitFor(() => expect(leerCola('u1')[0].estado.tipo).toBe('enviada'))
    await drenar()
    await conexion(false)
    await conexion(true)
    await drenar()

    expect(descartes()).toEqual(['/api/v1/Ventas/b1/descartar-borrador'])
    expect(leerCola('u1')[0]).not.toHaveProperty('borradorId')
  })

  it('si el servidor la rechaza (para revisar), el borrador queda', async () => {
    servidor({ alta: () => Promise.reject(new ApiError(400, 'Cliente inválido')) })
    enCola()
    renderHook(() => useVentasSinSenal())
    await waitFor(() => expect(leerCola('u1')[0].estado.tipo).toBe('revisar'))
    await drenar()
    expect(descartes()).toEqual([])
    expect(leerCola('u1')[0].borradorId).toBe('b1')
  })

  it('si el vendedor lo reabrió y le agregó productos mientras la venta esperaba, queda', async () => {
    let hayRed = false
    servidor({ alta: () => (hayRed ? grabada() : Promise.reject(new TypeError('Network request failed'))) })
    enCola()
    renderHook(() => useVentasSinSenal())
    await drenar()
    b1 = { version: 9, detalles: [linea('p1', 6), linea('p2', 1)] }
    await conexion(false)
    hayRed = true
    await conexion(true)
    await waitFor(() => expect(leerCola('u1')[0].estado.tipo).toBe('enviada'))
    await drenar()
    expect(releidas()).toBe(1)
    expect(descartes()).toEqual([])
    // Ya no es de esta venta: la cola deja de recordarlo y no vuelve a mirar.
    expect(leerCola('u1')[0]).not.toHaveProperty('borradorId')
    expect(leerCola('u1')[0]).not.toHaveProperty('borradorConocido')
  })

  it('un autoguardado de la misma venta que entró después de encolarla no cuenta como cambio: se borra', async () => {
    servidor({ alta: grabada })
    const enviado = claveCanonica(autoguardadoDesdeVenta(detalleDeB1() as never))
    b1 = { ...b1, version: 8 }
    enCola({ version: 7, sinConfirmar: [enviado] })
    renderHook(() => useVentasSinSenal())
    await waitFor(() => expect(descartes()).toEqual(['/api/v1/Ventas/b1/descartar-borrador']))
  })

  it.each([
    ['sin el dato (la guardó la versión anterior)', undefined],
    ['con el dato ilegible', 'x'],
    ['con otra forma', { version: '7', sinConfirmar: 'x' }],
  ])('una entrada con borrador y %s: la venta se manda y el borrador queda', async (_, borradorConocido) => {
    servidor({ alta: grabada })
    const v = enCola()
    mockDisco.set('ventas-sin-senal:u1', JSON.stringify([{ ...v, borradorConocido }]))
    renderHook(() => useVentasSinSenal())
    await waitFor(() => expect(leerCola('u1')[0].estado.tipo).toBe('enviada'))
    await drenar()
    expect(altas()).toHaveLength(1)
    expect(descartes()).toEqual([])
    expect(leerCola('u1')[0]).not.toHaveProperty('borradorId')
  })

  it('si el borrador ya no está (404 al releerlo), está resuelto', async () => {
    servidor({ alta: grabada })
    releer = () => Promise.reject(new ApiError(404, 'No existe'))
    enCola()
    renderHook(() => useVentasSinSenal())
    await waitFor(() => expect(leerCola('u1')[0]).not.toHaveProperty('borradorId'))
    expect(descartes()).toEqual([])
  })

  it('si no se pudo releer, no se borra y se prueba con la próxima señal', async () => {
    servidor({ alta: grabada })
    releer = () => Promise.reject(new TypeError('Network request failed'))
    enCola()
    renderHook(() => useVentasSinSenal())
    await waitFor(() => expect(leerCola('u1')[0].estado.tipo).toBe('enviada'))
    await drenar()
    expect(descartes()).toEqual([])
    expect(leerCola('u1')[0].borradorId).toBe('b1')
    releer = async () => detalleDeB1()
    await conexion(false)
    await conexion(true)
    await waitFor(() => expect(descartes()).toHaveLength(1))
  })

  it('si el vendedor lo retoma mientras se relee, no se borra', async () => {
    servidor({ alta: grabada })
    let contestar: () => void = () => undefined
    releer = () => new Promise((r) => { contestar = () => r(detalleDeB1()) })
    enCola()
    renderHook(() => useVentasSinSenal())
    await waitFor(() => expect(releidas()).toBe(1))
    guardarBorrador(CLAVE_VENTA_EN_CURSO, { ventaId: 'b1', tipo: 'Pedido' })
    await act(async () => { contestar() })
    await drenar()
    expect(descartes()).toEqual([])
    expect(leerCola('u1')[0].borradorId).toBe('b1')
  })

  it('una entrada guardada por la versión anterior (sin el campo) se manda igual y no descarta nada', async () => {
    servidor({ alta: grabada })
    encolarVenta('u1', { alta: alta(), cliente: {}, visto, yaSeIntento: true })
    const guardada = JSON.parse(mockDisco.get('ventas-sin-senal:u1')!)
    expect(guardada[0]).not.toHaveProperty('borradorId')
    renderHook(() => useVentasSinSenal())
    await waitFor(() => expect(leerCola('u1')[0].estado.tipo).toBe('enviada'))
    await drenar()
    expect(altas()).toHaveLength(1)
    expect(descartes()).toEqual([])
  })

  it('un borradorId ilegible no saca la venta de la cola ni descarta nada', async () => {
    servidor({ alta: grabada })
    const v = enCola()
    mockDisco.set('ventas-sin-senal:u1', JSON.stringify([{ ...v, borradorId: 7 }]))
    renderHook(() => useVentasSinSenal())
    await waitFor(() => expect(leerCola('u1')[0].estado.tipo).toBe('enviada'))
    await drenar()
    expect(descartes()).toEqual([])
  })

  it('si el descarte no llegó, el id queda (aunque pase el día) y se prueba con la próxima señal', async () => {
    let falla = true
    servidor({ alta: grabada, descarte: () => (falla ? Promise.reject(new TypeError('Network request failed')) : Promise.resolve(true)) })
    const v = enCola()
    const ayer = v.encoladaEn - 36 * 3600_000
    mockDisco.set('ventas-sin-senal:u1', JSON.stringify([{ ...v, encoladaEn: ayer }]))
    renderHook(() => useVentasSinSenal())
    await waitFor(() => expect(descartes()).toHaveLength(2))
    await drenar()
    expect(leerCola('u1')[0]).toMatchObject({ borradorId: 'b1', estado: { tipo: 'enviada' } })

    const otra = renderHook(() => useVentasSinSenal()) // abrir la app de nuevo: no se pierde por ser de ayer
    await drenar()
    expect(leerCola('u1')).toHaveLength(1)
    falla = false
    await conexion(false)
    await conexion(true)
    await waitFor(() => expect(leerCola('u1')).toEqual([]))
    otra.unmount()
  })

  it('si el vendedor está usando ese borrador en la venta en curso, no se descarta', async () => {
    servidor({ alta: grabada })
    guardarBorrador(CLAVE_VENTA_EN_CURSO, { ventaId: 'B1', tipo: 'Pedido' })
    enCola()
    renderHook(() => useVentasSinSenal())
    await waitFor(() => expect(leerCola('u1')[0].estado.tipo).toBe('enviada'))
    await drenar()
    expect(descartes()).toEqual([])
    borrarBorrador(CLAVE_VENTA_EN_CURSO)
    await conexion(false)
    await conexion(true)
    await waitFor(() => expect(descartes()).toHaveLength(1))
  })
})
