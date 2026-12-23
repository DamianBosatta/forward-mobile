import React from 'react'
import { Alert } from 'react-native'
import { act, fireEvent, render, renderHook, screen } from '@testing-library/react-native'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { useAuthStore } from '@/features/auth/store/auth.store'
import { storage } from '@/core/utils/storage'
import { useConfirmarVenta } from '@/features/venta-nueva/hooks/useConfirmarVenta'
import { AccionesVenta } from '@/features/venta-nueva/components/AccionesVenta'
import { producto } from '@/features/venta-nueva/__testing__/producto'
import { AccionesDeVenta } from '@/features/ventas/components/AccionesDeVenta'
import { useEnvioDelCobro } from '@/features/cuentas/hooks/useEnvioDelCobro'
import type { FormCobro } from '@/features/cuentas/lib/cobro'
import { cambiarJornada } from '../lib/estadoJornada'
import { useUiJornada } from '../lib/uiJornada'

// Los puntos de D1: donde nace una venta o un cobro. Sin jornada no sale nada al servidor y se ofrece iniciarla.
const mockPost = jest.fn()
const mockPut = jest.fn()
jest.mock('@/core/api/client', () => ({
  ...jest.requireActual('@/core/api/client'),
  api: { get: jest.fn(async () => null), post: (...a: unknown[]) => mockPost(...a), put: (...a: unknown[]) => mockPut(...a), postConSobre: (...a: unknown[]) => mockPost(...a) },
}))
jest.mock('expo-router', () => ({ useRouter: () => ({ replace: jest.fn(), push: jest.fn(), back: jest.fn() }) }))
jest.mock('@/features/venta-nueva/hooks/useDepositoDeVenta', () => ({ useDepositoDeVenta: () => 'd1' }))

const ABIERTA = { id: 'j1', iniciadaEn: new Date(Date.now() - 60_000).toISOString(), cierreAutomaticoEl: new Date(Date.now() + 3_600_000).toISOString(), conUbicacion: true }
const jornada = (requiere: boolean, abierta = false) => cambiarJornada('u', (e) => ({ ...e, requiere, jornada: abierta ? ABIERTA : null }))
const envoltorio = () => {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })
  return ({ children }: { children: React.ReactNode }) => <QueryClientProvider client={qc}>{children}</QueryClientProvider>
}
const hoja = () => useUiJornada.getState().hojaVisible

const pala = producto({ real: 100, disponible: 100 })
const borrador = { borrador: null, cerrar: jest.fn(), descartar: jest.fn(), descartarSinEsperar: jest.fn(), paraLaCola: () => ({}), flush: jest.fn(async () => 1) }
const confirmar = async (extra: object = {}) => {
  const datos = {
    clienteId: 'c1', cliente: null, esPedido: true, descuentoGeneral: 0, borrador, alGuardar: jest.fn(),
    lineas: [{ productoId: pala.id, producto: pala, cantidad: 1, descuentoPct: 0 }],
    cabecera: { metodoEntrega: 1, fecha: null, flete: 0, observaciones: '', conFactura: false },
    ...extra,
  }
  const { result } = renderHook(() => useConfirmarVenta(datos as never), { wrapper: envoltorio() })
  await act(async () => { await result.current.confirmar() })
}
const cobrar = async (contraparte?: 'cliente' | 'proveedor') => {
  const f = { monto: '100', medioPagoId: 'm1', requiereCaja: false, otrosMedios: [], referencia: '', observaciones: '' } as unknown as FormCobro
  const { result } = renderHook(() => useEnvioDelCobro('s1', f, false, contraparte), { wrapper: envoltorio() })
  await act(async () => { result.current.enviar(false) })
  return result.current.aviso
}

beforeEach(() => {
  storage.clearAll()
  mockPost.mockReset().mockResolvedValue({ ventaId: 'v1', version: 1, message: 'ok', estado: 2 })
  mockPut.mockReset().mockResolvedValue({ ventaId: 'v1', version: 2, message: 'ok', estado: 2 })
  useUiJornada.getState().limpiar()
  useAuthStore.setState({ isAuthenticated: true, user: { id: 'u', username: 'u', roles: [], permissions: [{ module: 'MOD_VENTAS', canRead: true, canCreate: true, canUpdate: true, canDelete: true }] } } as never)
  jest.spyOn(Alert, 'alert').mockImplementation(() => {})
})
afterEach(() => jest.restoreAllMocks())

describe('sin jornada iniciada', () => {
  beforeEach(() => { jornada(true) })

  it('una venta nueva no se manda ni queda en la cola', async () => {
    await confirmar()
    expect(mockPost).not.toHaveBeenCalled()
    expect(hoja()).toBe(true)
  })
  it('un pedido retomado (ya con borrador) tampoco', async () => {
    await confirmar({ borrador: { ...borrador, borrador: { id: 'b1' } } })
    expect(mockPost).not.toHaveBeenCalled()
    expect(hoja()).toBe(true)
  })
  it('un presupuesto se guarda sin pedirla', async () => {
    await confirmar({ esPedido: false, borrador: { ...borrador, borrador: { id: 'b1' } } })
    expect(mockPost).toHaveBeenCalledWith('/api/v1/Ventas/b1/guardar-presupuesto', expect.anything())
    expect(hoja()).toBe(false)
  })
  it('un presupuesto sin borrador (no se pudo crear) también se guarda sin pedirla', async () => {
    await confirmar({ esPedido: false })
    expect(mockPost).toHaveBeenCalledWith('/api/v1/Ventas', expect.objectContaining({ tipoOperacion: 1 }))
    expect(hoja()).toBe(false)
  })
  it('editar una venta que ya existe sí', async () => {
    await confirmar({ edicion: { ventaId: 'v1', version: 1 } })
    expect(mockPut).toHaveBeenCalled()
    expect(hoja()).toBe(false)
  })
  it('un cobro a un cliente no se manda', async () => {
    await cobrar()
    expect(mockPost).not.toHaveBeenCalled()
    expect(hoja()).toBe(true)
  })
  it('un pago a un proveedor sí', async () => {
    await cobrar('proveedor')
    expect(mockPost).toHaveBeenCalled()
    expect(hoja()).toBe(false)
  })
  it('pasar un presupuesto a pedido no se ofrece, en ninguna de las dos pantallas', () => {
    const venta = { venta: { id: 'v9', version: 1, tipoOperacion: 1, estado: 1, codigoPedido: 'P-1' } } as never
    render(<AccionesDeVenta venta={venta} acciones={{ pasarAPedido: true, anular: { visible: false } } as never} onAnulada={jest.fn()} />, { wrapper: envoltorio() })
    fireEvent.press(screen.getByRole('button', { name: 'Pasar a pedido' }))
    expect(hoja()).toBe(true)
    useUiJornada.getState().limpiar()
    render(<AccionesVenta venta={venta} rotulo="x" />, { wrapper: envoltorio() })
    fireEvent.press(screen.getByRole('button', { name: /onvertir/ }))
    expect(hoja()).toBe(true)
    expect(Alert.alert).not.toHaveBeenCalled()
  })
})

it.each([['con la jornada abierta', true, true], ['si el servidor no la pide', false, false]])('%s se vende y se cobra como siempre', async (_, requiere, abierta) => {
  jornada(requiere, abierta)
  await confirmar()
  expect(mockPost).toHaveBeenCalledTimes(1)
  await cobrar()
  expect(mockPost).toHaveBeenCalledTimes(2)
  expect(hoja()).toBe(false)
})
