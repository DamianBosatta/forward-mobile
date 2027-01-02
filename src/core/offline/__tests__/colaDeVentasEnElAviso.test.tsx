import { act, renderHook } from '@testing-library/react-native'
import { cambiarEstado, encolarVenta } from '@/features/venta-sin-senal/lib/cola'
import { storage } from '@/core/utils/storage'
import { useAuthStore } from '@/core/auth/store/auth.store'
import { useSinMandar } from '@/features/cuenta/hooks/useSinMandar'
import { useEnviosEnEspera } from '../colasEnDisco'

const encolar = (usuarioId: string, clave: string) => encolarVenta(usuarioId, {
  alta: {
    clienteId: 'c1', depositoId: 'd1', tipoOperacion: 2, metodoEntrega: 1, entregaInmediata: false, descuentoGeneral: 0,
    items: [{ productoId: 'p1', cantidad: 1, descuentoPorcentaje: 0 }], claveIdempotencia: clave,
  },
  cliente: {}, visto: { total: 100, precios: { p1: 100 } },
})

describe('la cola de ventas en el aviso general (S8)', () => {
  beforeEach(() => {
    storage.clearAll()
    useAuthStore.setState({ user: { id: 'u1', permissions: [] } as never })
  })

  it('separa las que salen solas de las que esperan revisión; las ya resueltas no cuentan', () => {
    const { result } = renderHook(() => ({ salenSolas: useEnviosEnEspera('u1', '/'), sinMandar: useSinMandar() }))
    act(() => { for (const c of ['a', 'b', 'c', 'd', 'e']) encolar('u1', c); encolar('u2', 'z') })
    act(() => {
      cambiarEstado('u1', 'a', { tipo: 'revisar', mensaje: 'x' })
      cambiarEstado('u1', 'b', { tipo: 'enviada', ventaId: 'v1', codigo: null, estado: null })
      cambiarEstado('u1', 'c', { tipo: 'enBorradores', ventaId: 'b1', totalServidor: null })
    })
    // 3 sin mandar: las 2 que salen solas y la que espera revisión.
    expect(result.current.salenSolas).toBe(2)
    expect(result.current.sinMandar).toMatchObject({ ventas: 3, envios: 3, paraRevisar: true })
  })

  it('el aviso las cuenta en todas las pantallas', () => {
    encolar('u1', 'a')
    expect(renderHook(() => useEnviosEnEspera('u1', '/ventas/nueva')).result.current).toBe(1)
  })
})
