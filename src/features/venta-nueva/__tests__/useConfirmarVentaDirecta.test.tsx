import React from 'react'
import { Alert } from 'react-native'
import { act, renderHook } from '@testing-library/react-native'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { useAuthStore } from '@/core/auth/store/auth.store'
import { leerCola } from '@/features/venta-sin-senal/lib/cola'
import { METODO_ENTREGA } from '@/features/ventas/lib/venta-form-retiro'
import { useConfirmarVenta } from '../hooks/useConfirmarVenta'
import { producto } from '../__testing__/producto'
import type { Cabecera } from '../lib/payload'
import type { LineaCarrito } from '../lib/carrito'

const mockPost = jest.fn()
jest.mock('@/core/api/client', () => ({
  ...jest.requireActual('@/core/api/client'),
  api: { get: jest.fn(), put: jest.fn(), post: (...a: unknown[]) => mockPost(...a) },
}))
const mockReplace = jest.fn()
jest.mock('expo-router', () => ({ useRouter: () => ({ push: jest.fn(), back: jest.fn(), replace: mockReplace }) }))
jest.mock('expo-secure-store', () => ({ setItemAsync: jest.fn(), getItemAsync: jest.fn() }))

let qc: QueryClient
const wrapper = ({ children }: { children: React.ReactNode }) => <QueryClientProvider client={qc}>{children}</QueryClientProvider>
const borrador = { borrador: null, cerrar: jest.fn(), descartar: jest.fn(), descartarSinEsperar: jest.fn(), paraLaCola: () => ({}), flush: jest.fn() }
const lineas: LineaCarrito[] = [{ productoId: 'p1', producto: producto({ disponible: 10 }), cantidad: 2, descuentoPct: 0 }]
const directa: Cabecera = { metodoEntrega: METODO_ENTREGA.RetiroEnLocal, fecha: null, flete: 0, observaciones: '', entregaInmediata: true }
const comun: Cabecera = { metodoEntrega: METODO_ENTREGA.Logistica, fecha: '2026-12-15', flete: 0, observaciones: '' }

function hook(cabecera: Cabecera) {
  return renderHook(() => useConfirmarVenta({
    clienteId: 'c1', esPedido: true, lineas, descuentoGeneral: 0, cabecera, borrador: borrador as never, alGuardar: jest.fn(),
  }), { wrapper })
}
const { ApiError } = jest.requireActual('@/core/api/client')

beforeEach(() => {
  jest.clearAllMocks()
  jest.spyOn(Alert, 'alert').mockImplementation(() => undefined)
  qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  useAuthStore.setState({ user: { id: 'u-directa', roles: ['Vendedor'], permissions: [] } as never })
  mockPost.mockResolvedValue({ ventaId: 'v1', message: 'ok', estado: 1 })
})

describe('useConfirmarVenta: venta directa', () => {
  it('manda el alta con entregaInmediata en true y retiro en el local', async () => {
    const { result } = hook(directa)
    await act(async () => { await result.current.confirmar() })
    expect(mockPost).toHaveBeenCalledWith('/api/v1/Ventas', expect.objectContaining({ entregaInmediata: true, metodoEntrega: METODO_ENTREGA.RetiroEnLocal }))
    expect(mockReplace).toHaveBeenCalled()
  })

  it('la venta común sigue mandando entregaInmediata en false', async () => {
    const { result } = hook(comun)
    await act(async () => { await result.current.confirmar() })
    expect(mockPost).toHaveBeenCalledWith('/api/v1/Ventas', expect.objectContaining({ entregaInmediata: false }))
  })

  it('sin señal al confirmar: error claro, no se encola y no se navega', async () => {
    mockPost.mockRejectedValue(new TypeError('Network request failed'))
    const { result } = hook(directa)
    await act(async () => { await result.current.confirmar() })
    expect(result.current.error).toMatch(/^El servidor no respondió.*no se duplica/)
    expect(leerCola('u-directa')).toHaveLength(0)
    expect(Alert.alert).not.toHaveBeenCalled()
    expect(mockReplace).not.toHaveBeenCalled()
  })

  it('la venta común sin señal sigue quedando en el teléfono', async () => {
    mockPost.mockRejectedValue(new TypeError('Network request failed'))
    const { result } = hook(comun)
    await act(async () => { await result.current.confirmar() })
    expect(leerCola('u-directa')).toHaveLength(1)
  })

  it.each([
    ['VentaMostradorSinStock', /no hay stock suficiente/i],
    ['VentaMostradorDebajoDelMinimo', /mínimo rentable/i],
  ])('el rechazo %s se explica con un mensaje claro', async (codigo, esperado) => {
    mockPost.mockRejectedValue(new ApiError(400, 'texto técnico del servidor', undefined, codigo))
    const { result } = hook(directa)
    await act(async () => { await result.current.confirmar() })
    expect(result.current.error).toMatch(esperado)
    expect(result.current.error).not.toContain('texto técnico')
    expect(mockReplace).not.toHaveBeenCalled()
  })
})
