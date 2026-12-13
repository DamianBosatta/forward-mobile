import React from 'react'
import { act, renderHook as renderizar } from '@testing-library/react-native'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { useAuthStore } from '@/features/auth/store/auth.store'
import { METODO_ENTREGA } from '@/features/ventas/lib/venta-form-retiro'
import { useCabeceraVenta } from '../hooks/useCabeceraVenta'

const TODOS = { lunes: true, martes: true, miercoles: true, jueves: true, viernes: true, sabado: true, domingo: true }
const consulta = (data: unknown) => ({ data, isSuccess: true, isError: false, refetch: jest.fn() })
jest.mock('@/libs/api-client/configuracion', () => ({
  useDiasEntrega: () => consulta(TODOS),
  useFeriados: () => consulta([]),
}))
jest.mock('@/core/api/client', () => ({ ...jest.requireActual('@/core/api/client'), api: { get: jest.fn().mockResolvedValue({ ventaConFacturaPorDefecto: false }) } }))
const renderHook = <T,>(f: () => T) => renderizar(f, {
  wrapper: ({ children }: { children: React.ReactNode }) =>
    React.createElement(QueryClientProvider, { client: new QueryClient({ defaultOptions: { queries: { retry: false } } }) }, children),
})
const conCaja = (si: boolean) => useAuthStore.setState({ user: { id: 'u', roles: ['Vendedor'], permissions: si ? [{ module: 'CAP_OPERAR_CAJA', canRead: true }] : [] } as never })

describe('cabecera: venta directa', () => {
  it('se ofrece solo a quien opera caja, en el alta de un pedido', () => {
    conCaja(true)
    expect(renderHook(() => useCabeceraVenta('Pedido')).result.current.ventaDirecta.visible).toBe(true)
  })

  it.each([
    ['sin la capacidad de caja', false, 'Pedido', true],
    ['en un presupuesto', true, 'Presupuesto', true],
    ['al editar una venta', true, 'Pedido', false],
  ] as const)('no se ofrece %s', (_t, caja, tipo, esAlta) => {
    conCaja(caja)
    const { result } = renderHook(() => useCabeceraVenta(tipo, esAlta, undefined, esAlta))
    expect(result.current.ventaDirecta.visible).toBe(false)
    expect(result.current.cabecera.entregaInmediata).toBeFalsy()
  })

  it('encendida fija retiro en el local, sin fecha ni flete, y viaja entregaInmediata', () => {
    conCaja(true)
    const { result } = renderHook(() => useCabeceraVenta('Pedido'))
    act(() => result.current.setFleteTexto('3000'))
    act(() => result.current.ventaDirecta.set(true))
    expect(result.current.ventaDirecta.activa).toBe(true)
    expect(result.current.cabecera).toMatchObject({ metodoEntrega: METODO_ENTREGA.RetiroEnLocal, fecha: null, flete: 0, entregaInmediata: true })
  })

  it('apagada vuelve a logística, como la web', () => {
    conCaja(true)
    const { result } = renderHook(() => useCabeceraVenta('Pedido'))
    act(() => result.current.ventaDirecta.set(true))
    act(() => result.current.ventaDirecta.set(false))
    expect(result.current.cabecera.metodoEntrega).toBe(METODO_ENTREGA.Logistica)
    expect(result.current.cabecera.entregaInmediata).toBeFalsy()
  })

  it('si deja de poder (se pasa a presupuesto), no queda encendida', () => {
    conCaja(true)
    const { result, rerender } = renderizar((p: { t: 'Pedido' | 'Presupuesto' }) => useCabeceraVenta(p.t), {
      initialProps: { t: 'Pedido' },
      wrapper: ({ children }: { children: React.ReactNode }) =>
        React.createElement(QueryClientProvider, { client: new QueryClient() }, children),
    })
    act(() => result.current.ventaDirecta.set(true))
    rerender({ t: 'Presupuesto' })
    expect(result.current.cabecera.entregaInmediata).toBeFalsy()
  })
})
