// S11: "Mis números" with a paused query says "no signal", not "something failed on our side".
import React from 'react'
import { onlineManager, QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, render, screen, userEvent } from '@testing-library/react-native'
import { useAuthStore } from '@/core/auth/store/auth.store'
import { ReportesScreen } from '../ReportesScreen'

jest.mock('@/core/api/client', () => ({ API_URL: 'http://api.test', api: { get: jest.fn(() => new Promise(() => {})) } }))
const { api } = jest.requireMock('@/core/api/client') as { api: { get: jest.Mock } }
const get = api.get
jest.mock('expo-router/react-navigation', () => ({
  useNavigation: () => ({ dispatch: jest.fn() }),
  DrawerActions: { openDrawer: jest.fn() },
  useFocusEffect: (cb: () => void) => require('react').useEffect(cb, []),
}))
beforeEach(() => onlineManager.setOnline(false))
afterEach(() => { act(() => onlineManager.setOnline(true)) })
const volverLaSenal = () => act(async () => { onlineManager.setOnline(true) })

it('sin señal y sin nada guardado lo dice, con Reintentar', async () => {
  useAuthStore.setState({ user: { id: 'u1', roles: [], permissions: [{ module: 'MOD_VENTAS', canRead: true }] } } as never)
  render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><ReportesScreen /></QueryClientProvider>)
  expect(await screen.findByText('Parece que no hay señal. Probá de nuevo en un rato.')).toBeTruthy()
  expect(screen.getByRole('header', { name: 'No pudimos cargar los reportes' })).toBeTruthy()
  expect(screen.queryByText(/Algo salió mal/)).toBeNull()
})

it('vendedores: si se corta antes de abrir la lista, dice que no hay señal', async () => {
  onlineManager.setOnline(true)
  get.mockImplementation(async () => {
    onlineManager.setOnline(false)
    return { anio: 2026, mes: 10, periodo: { desde: '2026-10-01', hasta: '2026-10-31' }, vendedorId: null, puedeElegirVendedor: true,
      ventas: { facturado: 0, operaciones: 0, ticketPromedio: 0, cobrado: 0, margenBrutoPorcentaje: null },
      comisiones: { devengado: 0, reversiones: 0, neto: 0, pagado: 0, saldoActual: 0 },
      cobrosPendientes: { total: 0, clientes: 0, detalle: [] } }
  })
  useAuthStore.setState({ user: { id: 'u1', roles: [], permissions: [{ module: 'MOD_VENTAS', canRead: true }] } } as never)
  render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><ReportesScreen /></QueryClientProvider>)
  await userEvent.press(await screen.findByLabelText('Vendedor: Todos'))
  expect(await screen.findByText(/sin conexión/i)).toBeTruthy()
})
