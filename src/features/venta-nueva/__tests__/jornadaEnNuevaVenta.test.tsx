import React from 'react'
import { BackHandler } from 'react-native'
import { act, render, screen, userEvent, waitFor } from '@testing-library/react-native'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { useAuthStore } from '@/features/auth/store/auth.store'
import { storage } from '@/core/utils/storage'
import { cambiarJornada } from '@/features/jornada/lib/estadoJornada'
import { useUiJornada } from '@/features/jornada/lib/uiJornada'
import { VentaNuevaPantalla } from '../components/VentaNuevaPantalla'
import { useCarritoVenta } from '../hooks/useCarritoVenta'

// S1: en "Nueva venta" sin jornada, el pedido la pide al arrancar y el presupuesto sigue de largo hasta guardarse.
const mockPost = jest.fn()
const mockGet = jest.fn()
const mockPut = jest.fn()
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({ __esModule: true, default: () => ({ width: 360, height: 800, scale: 2, fontScale: 1 }) }))
jest.mock('@/core/api/client', () => ({
  ...jest.requireActual('@/core/api/client'),
  api: { get: (...a: unknown[]) => mockGet(...a), post: (...a: unknown[]) => mockPost(...a), put: (...a: unknown[]) => mockPut(...a) },
}))
jest.mock('expo-router', () => ({ useRouter: () => ({ push: jest.fn(), back: jest.fn(), replace: jest.fn() }) }))
jest.mock('expo-secure-store', () => ({ setItemAsync: jest.fn(), getItemAsync: jest.fn() }))
jest.mock('@/core/realtime/stockEnVivo', () => ({
  ...jest.requireActual('@/core/realtime/stockEnVivo'),
  gestorStock: { suscribir: () => () => {}, reintentar: jest.fn(), enVivo: () => false },
}))
jest.mock('../hooks/useUltimoPedido', () => ({ useUltimoPedido: () => ({ ultimo: { id: 'v0', fecha: '2026-12-01', totalAmount: 100 }, cargando: false, error: false }) }))
const mockBoton = (label: string, onPress: () => void) => {
  const { Pressable: P, Text: T } = require('react-native')
  return <P accessibilityRole="button" onPress={onPress}><T>{label}</T></P>
}
jest.mock('../components/ElegirClienteVenta', () => ({
  ElegirClienteVenta: ({ onElegir }: { onElegir: (c: object) => void }) =>
    mockBoton('Elegir Tarantino', () => onElegir({ id: 'c1', direccion: 'Tarantino 1898', nombreFantasia: 'Autoservicio Abel' })),
}))
jest.mock('../components/CatalogoVenta', () => ({
  CatalogoVenta: ({ onVerVenta }: { onVerVenta: () => void }) => (
    <>
      {mockBoton('Añadir pala', () => require('../hooks/useCarritoVenta').useCarritoVenta.getState().agregar(require('../__testing__/producto').producto()))}
      {mockBoton('Ver venta', onVerVenta)}
    </>
  ),
}))

const U = 'vendedor-jornada'
const TODOS = { lunes: true, martes: true, miercoles: true, jueves: true, viernes: true, sabado: true, domingo: true }
const ABIERTA = { id: 'j1', iniciadaEn: new Date(Date.now() - 60_000).toISOString(), cierreAutomaticoEl: new Date(Date.now() + 3_600_000).toISOString(), conUbicacion: true }
const hoja = () => useUiJornada.getState().hojaVisible
const borradores = () => mockPost.mock.calls.filter(([url]) => url === '/api/v1/Ventas/borradores')
const continuar = () => screen.getByRole('button', { name: /^Continuar a productos/ })
const repetir = () => screen.getByRole('button', { name: 'Repetir el último pedido' })

async function elegirCliente() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })
  render(<QueryClientProvider client={qc}><VentaNuevaPantalla /></QueryClientProvider>)
  await userEvent.press(screen.getByRole('button', { name: 'Elegir Tarantino' }))
}

beforeEach(() => {
  storage.clearAll()
  mockPost.mockReset().mockResolvedValue({ ventaId: 'b1', version: 7, message: 'ok' })
  mockPut.mockReset().mockImplementation((_u: string, b: { version: number }) => Promise.resolve({ ventaId: 'b1', version: b.version + 1, message: 'ok' }))
  mockGet.mockReset().mockImplementation((url: string) => Promise.resolve(url.includes('dias-entrega') ? TODOS : url.includes('feriados') ? [] : undefined))
  useAuthStore.setState({ user: { id: U, roles: ['Vendedor'], permissions: [], maxDescuentoPorcentaje: 10 } as never })
  useCarritoVenta.setState({ lineas: [] })
  useUiJornada.getState().limpiar()
  cambiarJornada(U, (e) => ({ ...e, requiere: true, jornada: null }))
  jest.spyOn(BackHandler, 'addEventListener').mockImplementation(() => ({ remove: jest.fn() }))
})
afterEach(() => jest.restoreAllMocks())

describe.each([
  ['Continuar a productos', continuar],
  ['Repetir el último pedido', repetir],
])('pedido sin jornada: "%s"', (_, boton) => {
  it('muestra la hoja y no crea el borrador; con la jornada iniciada, el mismo cliente sigue elegido', async () => {
    await elegirCliente()
    await userEvent.press(boton())
    expect(hoja()).toBe(true)
    expect(borradores()).toHaveLength(0)
    expect(screen.getByText('Paso 1 de 4')).toBeTruthy()

    act(() => { useUiJornada.getState().limpiar(); cambiarJornada(U, (e) => ({ ...e, jornada: ABIERTA })) })
    await userEvent.press(boton())
    await waitFor(() => expect(borradores()).toHaveLength(1))
    expect(borradores()[0][1]).toMatchObject({ clienteId: 'c1', tipoOperacion: 'Pedido' })
    expect(hoja()).toBe(false)
  })
})

describe('presupuesto sin jornada', () => {
  it('entra, sigue y se guarda sin que aparezca la hoja', async () => {
    await elegirCliente()
    await userEvent.press(screen.getByRole('radio', { name: /Presupuesto/ }))
    await userEvent.press(continuar())
    await waitFor(() => expect(borradores()).toHaveLength(1))
    await userEvent.press(screen.getByRole('button', { name: 'Añadir pala' }))
    await userEvent.press(screen.getByRole('button', { name: 'Ver venta' }))
    await userEvent.press(await screen.findByRole('button', { name: 'Continuar a entrega' }))
    await screen.findByText('Paso 4 de 4')
    await userEvent.press(screen.getByRole('button', { name: 'Confirmar venta' }))

    await waitFor(() => expect(mockPost).toHaveBeenCalledWith('/api/v1/Ventas/b1/guardar-presupuesto', expect.anything()), { timeout: 3000 })
    expect(hoja()).toBe(false)
  })
})
