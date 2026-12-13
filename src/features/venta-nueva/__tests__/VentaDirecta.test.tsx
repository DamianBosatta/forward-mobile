import React from 'react'
import { storage } from '@/core/utils/storage'
import { render, screen, userEvent, waitFor } from '@testing-library/react-native'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { useThemeStore } from '@/libs/theme'
import { useAuthStore } from '@/features/auth/store/auth.store'
import { VentaNuevaPantalla } from '../components/VentaNuevaPantalla'
import { useCarritoVenta } from '../hooks/useCarritoVenta'
import { producto } from '../__testing__/producto'

const mockPost = jest.fn()
const mockGet = jest.fn()
const mockDims = jest.fn()
let mockConectado = true
jest.mock('@/core/utils/useNetworkStatus', () => ({ useNetworkStatus: () => ({ isConnected: mockConectado }) }))
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({ __esModule: true, default: () => mockDims() }))
jest.mock('@/core/api/client', () => ({
  ...jest.requireActual('@/core/api/client'),
  api: { get: (...a: unknown[]) => mockGet(...a), post: (...a: unknown[]) => mockPost(...a), put: jest.fn() },
}))
const mockReplace = jest.fn()
jest.mock('expo-router', () => ({
  useRouter: () => ({ push: jest.fn(), back: jest.fn(), replace: mockReplace }),
  useLocalSearchParams: () => ({}),
  Redirect: () => null,
}))
jest.mock('expo-secure-store', () => ({ setItemAsync: jest.fn(), getItemAsync: jest.fn() }))
const mockBoton = (label: string, onPress: () => void) => {
  const { Pressable: P, Text: T } = require('react-native')
  return <P accessibilityRole="button" onPress={onPress}><T>{label}</T></P>
}
jest.mock('../components/ElegirClienteVenta', () => ({
  ElegirClienteVenta: ({ onElegir }: { onElegir: (c: object) => void }) =>
    mockBoton('Elegir Tarantino', () => onElegir({ id: 'c1', direccion: 'Tarantino 1898', nombreFantasia: 'Autoservicio Abel' })),
}))
jest.mock('../components/CatalogoVenta', () => ({ CatalogoVenta: ({ onVerVenta }: { onVerVenta: () => void }) => mockBoton('Ver venta', onVerVenta) }))

const TODOS = { lunes: true, martes: true, miercoles: true, jueves: true, viernes: true, sabado: true, domingo: true }
const CAJA = { module: 'CAP_OPERAR_CAJA', canRead: true }
const CANTIDADES = { module: 'CAP_VER_CANTIDADES_STOCK', canRead: true }
const conStock = producto({ id: 'p1', real: 100, disponible: 100 })
const sinStock = producto({ id: 'p2', nombre: 'Perfume sin stock', real: 0, disponible: 0, puedeVenderse: false })

function pantalla() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })
  return render(<QueryClientProvider client={qc}><VentaNuevaPantalla /></QueryClientProvider>)
}
async function irAEntrega(prods = [conStock]) {
  pantalla()
  await userEvent.press(screen.getByRole('button', { name: 'Elegir Tarantino' }))
  await userEvent.press(screen.getByRole('button', { name: /^Continuar a productos/ }))
  await userEvent.press(screen.getByRole('button', { name: 'Ver venta' }))
  useCarritoVenta.setState({ lineas: prods.map((p) => ({ productoId: p.id, producto: p, cantidad: 2, descuentoPct: 0 })) })
  await waitFor(() => expect(screen.getByRole('button', { name: 'Continuar a entrega' })).toBeEnabled())
  await userEvent.press(screen.getByRole('button', { name: 'Continuar a entrega' }))
  await screen.findByText('Fecha de entrega')
}
const cuerpoDelAlta = () => mockPost.mock.calls.find((c) => c[0] === '/api/v1/Ventas')?.[1]
const interruptor = () => screen.queryByRole('switch', { name: 'Venta directa (se lleva ahora)' })

describe.each([['light', 390], ['dark', 390], ['light', 820], ['dark', 820]] as const)('venta directa, tema %s, ancho %s', (modo, ancho) => {
  beforeEach(() => {
    storage.clearAll()
    useThemeStore.setState({ mode: modo })
    mockConectado = true
    mockPost.mockReset().mockResolvedValue({ ventaId: 'b1', version: 7, message: 'ok' })
    mockReplace.mockReset()
    mockGet.mockReset().mockImplementation((url: string) => Promise.resolve(
      url.includes('con-factura-por-defecto') ? { ventaConFacturaPorDefecto: false }
        : url.includes('dias-entrega') ? TODOS : url.includes('feriados') ? [] : url.includes('socios-comerciales/c1') ? { id: 'c1', direccion: 'Tarantino 1898' } : undefined))
    mockDims.mockReturnValue({ width: ancho, height: 800, scale: 2, fontScale: 1 })
    useCarritoVenta.setState({ lineas: [] })
    useAuthStore.setState({ user: { id: 'u', roles: ['Vendedor'], permissions: [CAJA, CANTIDADES], maxDescuentoPorcentaje: 10 } as never })
  })
  afterAll(() => useThemeStore.setState({ mode: 'system' }))

  it('sin la capacidad de caja no hay interruptor', async () => {
    useAuthStore.setState({ user: { id: 'u', roles: ['Vendedor'], permissions: [CANTIDADES] } as never })
    await irAEntrega()
    expect(interruptor()).toBeNull()
  })

  it('con la capacidad de caja se ofrece, apagado, y la venta común muestra fecha y logística', async () => {
    await irAEntrega()
    expect(interruptor()).toBeTruthy()
    expect(interruptor()).not.toBeChecked()
    expect(screen.getByText('Fecha de entrega')).toBeTruthy()
    expect(screen.getByRole('radio', { name: 'Logística' })).toBeTruthy()
  })

  it('encendido: retira en el local, se ocultan fecha y flete, y avisa lo que hace', async () => {
    await irAEntrega()
    await userEvent.press(interruptor()!)
    expect(interruptor()).toBeChecked()
    expect(screen.queryByText('Fecha de entrega')).toBeNull()
    expect(screen.queryByText('Flete ($)')).toBeNull()
    expect(screen.getByText(/Retira en el local/)).toBeTruthy()
    expect(screen.getByText('Descuenta el stock y la deja entregada')).toBeTruthy()
  })

  it('confirmar pide la hoja "¿Confirmar venta directa?" y recién ahí manda entregaInmediata en true', async () => {
    await irAEntrega()
    await userEvent.press(interruptor()!)
    await waitFor(() => expect(screen.getByRole('button', { name: 'Confirmar venta' })).toBeEnabled())
    await userEvent.press(screen.getByRole('button', { name: 'Confirmar venta' }))
    expect(await screen.findByText('¿Confirmar venta directa?')).toBeTruthy()
    expect(screen.getByText('Se descuenta el stock y la venta queda entregada.')).toBeTruthy()
    expect(cuerpoDelAlta()).toBeUndefined()
    await userEvent.press(screen.getByRole('button', { name: /^Confirmar$/ }))
    await waitFor(() => expect(cuerpoDelAlta()).toBeDefined())
    expect(cuerpoDelAlta()).toMatchObject({ entregaInmediata: true, metodoEntrega: 2 })
  })

  it('cancelar la hoja no manda nada', async () => {
    await irAEntrega()
    await userEvent.press(interruptor()!)
    await waitFor(() => expect(screen.getByRole('button', { name: 'Confirmar venta' })).toBeEnabled())
    await userEvent.press(screen.getByRole('button', { name: 'Confirmar venta' }))
    await userEvent.press(await screen.findByRole('button', { name: /^Cancelar$/ }))
    expect(cuerpoDelAlta()).toBeUndefined()
    expect(screen.queryByText('¿Confirmar venta directa?')).toBeNull()
  })

  it('la venta común confirma sin hoja y manda entregaInmediata en false', async () => {
    await irAEntrega()
    await userEvent.press(screen.getByRole('button', { name: 'Confirmar venta' }))
    await waitFor(() => expect(cuerpoDelAlta()).toBeDefined())
    expect(screen.queryByText('¿Confirmar venta directa?')).toBeNull()
    expect(cuerpoDelAlta().entregaInmediata).toBe(false)
  })

  it('sin conexión el interruptor se deshabilita con "Necesita conexión"', async () => {
    mockConectado = false
    await irAEntrega()
    expect(interruptor()).toBeDisabled()
    expect(screen.getByText('Necesita conexión')).toBeTruthy()
  })

  it('un producto sin stock se marca y no deja confirmar la venta directa', async () => {
    await irAEntrega([conStock, sinStock])
    await userEvent.press(interruptor()!)
    expect(screen.getByText(/Sacá los productos sin stock/)).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Confirmar venta' })).toBeDisabled()
    // apagado, la venta común con falta de stock sigue como siempre (queda por autorizar)
    await userEvent.press(interruptor()!)
    expect(screen.getByRole('button', { name: 'Confirmar venta' })).toBeEnabled()
  })
})
