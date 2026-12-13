import React from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, userEvent } from '@testing-library/react-native'
import { conTema, TEMAS } from '@/core/ui/fw/__testing__/tema'
import { useAuthStore } from '@/features/auth/store/auth.store'
import { MovimientosDeStock } from '../MovimientosDeStock'

const mockPush = jest.fn()
jest.mock('expo-router', () => ({ router: { push: (...a: unknown[]) => mockPush(...a) }, useNavigation: () => ({ dispatch: jest.fn() }) }))

let mockItems: unknown[] = []
jest.mock('../../hooks/useConsultasDeStock', () => ({
  useMovimientosDeStock: () => ({
    data: { pages: [{ items: mockItems }] }, isLoading: false, isError: false, error: null, dataUpdatedAt: 0,
    hasNextPage: false, isFetchingNextPage: false, fetchNextPage: jest.fn(), refetch: jest.fn(),
  }),
}))

const mov = (id: string, extra: object) => ({
  id, tipoLabel: 'Ajuste', fecha: '2026-12-13T13:42:00Z', cantidad: -1, direccion: 'Salida', usuarioNombre: 'Ana G.', ...extra,
})
const RESERVA = mov('m1', { tipoLabel: 'Reserva', cantidad: -2, origenTipo: 'Venta', origenNumero: 'V-1234', referenciaId: 'venta-1' })
const COMPRA = mov('m2', { tipoLabel: 'Compra', cantidad: 5, origenTipo: 'Compra', origenNumero: 'C-0232', referenciaId: 'compra-1' })
const AJUSTE = mov('m3', { tipoLabel: 'Ajuste' })
const ROTURA = mov('m4', { tipoLabel: 'Rotura' })
const TRANSFERENCIA = mov('m5', { tipoLabel: 'Transferencia', transferenciaId: 't-1', otroDepositoNombre: 'Norte' })

const permisos = (modulos: string[]) =>
  useAuthStore.setState({
    user: { id: 'u1', username: 'v', email: 'v@x.com', roles: ['Empleado'], permissions: modulos.map((module) => ({ module, canRead: true, canCreate: true })) } as never,
  })

function pintar(onCerrar = jest.fn()) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  render(<QueryClientProvider client={qc}><MovimientosDeStock visible onCerrar={onCerrar} productoId="p1" producto="Kaiak 100 ml" /></QueryClientProvider>)
  return onCerrar
}

describe.each(TEMAS)('origen del movimiento de stock (%s)', (tema) => {
  beforeEach(() => {
    jest.clearAllMocks()
    conTema(tema)
    permisos(['MOD_VENTAS', 'MOD_COMPRAS'])
    mockItems = [RESERVA, COMPRA, AJUSTE, ROTURA, TRANSFERENCIA]
  })

  it('"Reserva · Venta V-1234" se toca y abre la venta, cerrando el historial', async () => {
    const onCerrar = pintar()
    await userEvent.press(await screen.findByRole('link', { name: /Reserva · Venta V-1234/ }))
    expect(onCerrar).toHaveBeenCalledTimes(1)
    expect(mockPush).toHaveBeenCalledWith({ pathname: '/(tabs)/ventas/[id]', params: { id: 'venta-1' } })
  })

  it('"Compra · Compra C-0232" abre la compra', async () => {
    pintar()
    await userEvent.press(await screen.findByRole('link', { name: /Compra · Compra C-0232/ }))
    expect(mockPush).toHaveBeenCalledWith({ pathname: '/(tabs)/compras/[id]', params: { id: 'compra-1' } })
  })

  it('un ajuste y una rotura sin origen dicen "Ajuste manual — sin documento" y no se tocan', async () => {
    pintar()
    expect(await screen.findAllByText('Ajuste manual — sin documento')).toHaveLength(2)
    expect(screen.getAllByRole('link')).toHaveLength(2)
  })

  it('una transferencia no dice "Ajuste manual"', async () => {
    mockItems = [TRANSFERENCIA]
    pintar()
    await screen.findByText('Transferencia')
    expect(screen.queryByText('Ajuste manual — sin documento')).toBeNull()
  })

  it('sin permiso de ventas el origen se lee pero no se toca', async () => {
    permisos(['MOD_COMPRAS'])
    pintar()
    expect(await screen.findByText('Reserva · Venta V-1234')).toBeTruthy()
    expect(screen.queryByRole('link', { name: /Venta V-1234/ })).toBeNull()
    expect(screen.getByRole('link', { name: /Compra C-0232/ })).toBeTruthy()
  })

  it('con origen pero sin id del documento, tampoco se toca', async () => {
    mockItems = [mov('m6', { tipoLabel: 'Reserva', origenTipo: 'Venta', origenNumero: 'V-9', referenciaId: null })]
    pintar()
    expect(await screen.findByText('Reserva · Venta V-9')).toBeTruthy()
    expect(screen.queryAllByRole('link')).toHaveLength(0)
  })
})
