import React from 'react'
import { act, fireEvent, render, screen, userEvent } from '@testing-library/react-native'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { useAuthStore } from '@/features/auth/store/auth.store'
import { VentaNuevaPantalla } from '../components/VentaNuevaPantalla'
import { useCarritoVenta } from '../hooks/useCarritoVenta'

const mockGet = jest.fn()
const mockDims = jest.fn()
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({ __esModule: true, default: () => mockDims() }))
jest.mock('@/core/api/client', () => ({
  ...jest.requireActual('@/core/api/client'),
  api: { get: (...a: unknown[]) => mockGet(...a), post: jest.fn().mockResolvedValue({ ventaId: 'b1', version: 7, message: 'ok' }), put: jest.fn() },
}))
jest.mock('expo-router', () => ({ useRouter: () => ({ push: jest.fn(), back: jest.fn(), replace: jest.fn() }) }))
jest.mock('expo-secure-store', () => ({ setItemAsync: jest.fn(), getItemAsync: jest.fn() }))
jest.mock('@/core/realtime/stockEnVivo', () => ({
  ...jest.requireActual('@/core/realtime/stockEnVivo'),
  gestorStock: { suscribir: () => () => {}, reintentar: jest.fn(), enVivo: () => false },
}))
let mockTeclado = false
jest.mock('@/core/utils/useTecladoVisible', () => ({
  useTecladoVisible: () => mockTeclado,
  useTeclado: () => ({ visible: mockTeclado, arriba: 0 }),
}))
jest.mock('../components/ElegirClienteVenta', () => ({
  ElegirClienteVenta: ({ onElegir }: { onElegir: (c: object) => void }) => {
    const { Pressable: P, Text: T } = require('react-native')
    return <P accessibilityRole="button" onPress={() => onElegir({ id: 'c1', direccion: 'Tarantino 1898', nombreFantasia: 'Autoservicio Abel' })}><T>Elegir Tarantino</T></P>
  },
}))
// El catálogo real tiene sus tests: acá solo importa lo que la pantalla le pasa y lo que esconde.
jest.mock('../components/CatalogoVenta', () => ({
  CatalogoVenta: ({ onBuscando, compacto }: { onBuscando?: (b: boolean) => void; compacto?: boolean }) => {
    const { TextInput: I, Text: T } = require('react-native')
    return <><I accessibilityLabel="buscador" onFocus={() => onBuscando?.(true)} onBlur={() => onBuscando?.(false)} /><T>{compacto ? 'compacto' : 'normal'}</T></>
  },
}))

const TODOS = { lunes: true, martes: true, miercoles: true, jueves: true, viernes: true, sabado: true, domingo: true }

function pantalla() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })
  return render(<QueryClientProvider client={qc}><VentaNuevaPantalla /></QueryClientProvider>)
}
async function alCatalogo() {
  const r = pantalla()
  await userEvent.press(screen.getByRole('button', { name: 'Elegir Tarantino' }))
  await userEvent.press(screen.getByRole('button', { name: /^Continuar a productos/ }))
  await screen.findByText('Paso 2 de 4')
  return r
}
const conTeclado = (visible: boolean, r: ReturnType<typeof pantalla>) => { mockTeclado = visible; r.rerender(<QueryClientProvider client={new QueryClient()}><VentaNuevaPantalla /></QueryClientProvider>) }

describe.each(['light', 'dark'])('Nueva venta, paso 2 con el teclado de la búsqueda (%s)', () => {
  beforeEach(() => {
    mockTeclado = false
    mockGet.mockReset().mockImplementation((url: string) => Promise.resolve(url.includes('dias-entrega') ? TODOS : url.includes('feriados') ? [] : undefined))
    mockDims.mockReturnValue({ width: 360, height: 800, scale: 2, fontScale: 1 })
    useAuthStore.setState({ user: { roles: ['Vendedor'], permissions: [], maxDescuentoPorcentaje: 10 } as never })
    useCarritoVenta.setState({ lineas: [] })
  })

  it('con el teclado cerrado la pantalla es la de siempre', async () => {
    await alCatalogo()
    fireEvent(screen.getByLabelText('buscador'), 'focus')
    expect(screen.getByText('Paso 2 de 4')).toBeTruthy()
    expect(screen.getByText('normal')).toBeTruthy()
  })

  it('teclado abierto por la búsqueda: sin barra de pasos, compacto; el buscador sigue siendo el mismo', async () => {
    const r = await alCatalogo()
    const antes = screen.getByLabelText('buscador')
    fireEvent(antes, 'focus')
    conTeclado(true, r)
    expect(screen.queryByText('Paso 2 de 4')).toBeNull()
    expect(screen.queryByText('Nueva venta')).toBeNull()
    expect(screen.queryByText('Tarantino 1898')).toBeNull()
    expect(screen.getByText('compacto')).toBeTruthy()
    expect(screen.getByLabelText('buscador')).toBe(antes)
    conTeclado(false, r)
    expect(screen.getByText('Paso 2 de 4')).toBeTruthy()
    expect(screen.getByText('Nueva venta')).toBeTruthy()
    expect(screen.getByText('Tarantino 1898')).toBeTruthy()
    expect(screen.getByText('normal')).toBeTruthy()
    expect(screen.getByLabelText('buscador')).toBe(antes)
  })

  it('teclado abierto por otro campo (el foco no está en la búsqueda): la pantalla no cambia', async () => {
    const r = await alCatalogo()
    fireEvent(screen.getByLabelText('buscador'), 'focus')
    fireEvent(screen.getByLabelText('buscador'), 'blur')
    act(() => conTeclado(true, r))
    expect(screen.getByText('Paso 2 de 4')).toBeTruthy()
    expect(screen.getByText('normal')).toBeTruthy()
  })
})
