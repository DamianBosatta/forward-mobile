import { act, renderHook } from '@testing-library/react-native'
import { cambiarEstado, encolarVenta } from '@/features/venta-sin-senal/lib/cola'
import { storage } from '@/core/utils/storage'
import { useEnviosEnEspera, useSinMandarPorCola } from '../colasEnDisco'

const encolar = (usuarioId: string, clave: string) => encolarVenta(usuarioId, {
  alta: {
    clienteId: 'c1', depositoId: 'd1', tipoOperacion: 2, metodoEntrega: 1, entregaInmediata: false, descuentoGeneral: 0,
    items: [{ productoId: 'p1', cantidad: 1, descuentoPorcentaje: 0 }], claveIdempotencia: clave,
  },
  cliente: {}, visto: { total: 100, precios: { p1: 100 } },
})

describe('la cola de ventas en el aviso general (S8)', () => {
  beforeEach(() => storage.clearAll())

  it('separa las que salen solas de las que esperan revisión; las ya resueltas no cuentan', () => {
    const { result } = renderHook(() => useSinMandarPorCola('u1'))
    act(() => { for (const c of ['a', 'b', 'c', 'd', 'e']) encolar('u1', c); encolar('u2', 'z') })
    act(() => {
      cambiarEstado('u1', 'a', { tipo: 'revisar', mensaje: 'x' })
      cambiarEstado('u1', 'b', { tipo: 'enviada', ventaId: 'v1', codigo: null, estado: null })
      cambiarEstado('u1', 'c', { tipo: 'enBorradores', ventaId: 'b1', totalServidor: null })
    })
    expect(result.current.ventas).toEqual({ salenSolas: 2, paraRevisar: 1 })
  })

  it('el aviso las cuenta en todas las pantallas', () => {
    encolar('u1', 'a')
    expect(renderHook(() => useEnviosEnEspera('u1', '/ventas/nueva')).result.current).toBe(1)
  })
})
