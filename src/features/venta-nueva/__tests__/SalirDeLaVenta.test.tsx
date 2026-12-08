import React from 'react'
import { Alert, BackHandler } from 'react-native'
import { act, render, screen, userEvent, waitFor } from '@testing-library/react-native'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { useAuthStore } from '@/features/auth/store/auth.store'
import { storage } from '@/core/utils/storage'
import { guardarBorrador, leerBorrador } from '@/core/borradores/almacen'
import { registrarAnfitrionDeAviso, type PedidoDeAviso } from '@/core/borradores/salidaConTrabajo'
import { CLAVE_VENTA_EN_CURSO, VentaNuevaPantalla } from '../components/VentaNuevaPantalla'
import { useCarritoVenta } from '../hooks/useCarritoVenta'
import { producto } from '../__testing__/producto'

// El atrás de Android y la flecha de la barra pasan por el hook real (S2): acá se prueba la regla de salida de la venta.
jest.unmock('@/core/hooks/useCambiosSinGuardar')
jest.mock('expo-router/react-navigation', () => ({
  usePreventRemove: () => jest.fn(),
  useFocusEffect: (cb: () => void | (() => void)) => require('react').useEffect(cb, [cb]),
}))
const mockBack = jest.fn()
jest.mock('expo-router', () => ({
  router: { back: (...a: unknown[]) => mockBack(...a) },
  useRouter: () => ({ push: jest.fn(), back: (...a: unknown[]) => mockBack(...a), replace: jest.fn() }),
}))
jest.mock('expo-secure-store', () => ({ setItemAsync: jest.fn(), getItemAsync: jest.fn() }))
jest.mock('@/core/realtime/stockEnVivo', () => ({
  ...jest.requireActual('@/core/realtime/stockEnVivo'),
  gestorStock: { suscribir: () => () => {}, reintentar: jest.fn(), enVivo: () => false },
}))
const mockPost = jest.fn()
const mockGet = jest.fn()
const mockPut = jest.fn()
const mockDims = jest.fn()
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({ __esModule: true, default: () => mockDims() }))
jest.mock('@/core/api/client', () => ({
  ...jest.requireActual('@/core/api/client'),
  api: { get: (...a: unknown[]) => mockGet(...a), post: (...a: unknown[]) => mockPost(...a), put: (...a: unknown[]) => mockPut(...a) },
}))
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
jest.setTimeout(20_000)

const TODOS = { lunes: true, martes: true, miercoles: true, jueves: true, viernes: true, sabado: true, domingo: true }
const pala = producto({ precioVenta: 2600 })
const ventaGuardada = {
  venta: { id: 'b9', clienteId: 'c7', version: 4, estado: 1, tipoOperacion: 1, porcentajeDescuento: 0, metodoEntrega: 2, metodoEntregaNombre: 'RetiroEnLocal', fechaEntrega: null, cargoFleteAmount: 0, observaciones: '' },
  detalles: [{ id: 'i1', productoId: 'p1', productoNombre: 'Pala vieja', cantidad: 3, precioUnitario: 2496, porcentajeDescuentoItem: 0, stockDisponible: 0 }],
  bultos: [],
}
const socio = { id: 'c7', direccion: 'Tarantino 1898', nombreFantasia: 'Autoservicio Abel', razonSocial: 'Abel SRL' }

let oyentes: Array<() => boolean> = []
let alerta: jest.SpyInstance
const alTerminar = jest.fn()

function pantalla(props: React.ComponentProps<typeof VentaNuevaPantalla> = {}) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })
  return render(<QueryClientProvider client={qc}><VentaNuevaPantalla alTerminar={alTerminar} {...props} /></QueryClientProvider>)
}
const retomada = () => pantalla({ abrir: { modo: 'retomar', ventaId: 'b9', tipo: 'Presupuesto' } })
/** El atrás de Android: manda el último oyente que lo atiende, como el sistema. */
const atrasDeAndroid = () => act(() => { [...oyentes].reverse().some((f) => f()) })
const flecha = () => userEvent.press(screen.getByRole('button', { name: 'Volver' }))
const titulos = () => alerta.mock.calls.map((c) => c[0])
const SALIR = '¿Querés guardar antes de salir?'
const botones = () => Object.fromEntries(alerta.mock.calls[0][2]!.map((b: { text: string }) => [b.text, b])) as Record<string, { onPress: () => void }>

/** Cliente elegido y en el catálogo (paso 2): el primer paso de una venta nueva con borrador. */
async function soloElCliente() {
  pantalla()
  await userEvent.press(screen.getByRole('button', { name: 'Elegir Tarantino' }))
  await userEvent.press(screen.getByRole('button', { name: /^Continuar a productos/ }))
  await screen.findByText('Paso 2 de 4')
}
async function alCarrito() {
  await soloElCliente()
  await userEvent.press(screen.getByRole('button', { name: 'Añadir pala' }))
  await userEvent.press(screen.getByRole('button', { name: 'Ver venta' }))
  await screen.findByText('Paso 3 de 4')
}

beforeEach(() => {
  jest.clearAllMocks()
  storage.clearAll()
  oyentes = []
  jest.spyOn(BackHandler, 'addEventListener').mockImplementation((_e, f) => { const g = f as () => boolean; oyentes.push(g); return { remove: () => { oyentes = oyentes.filter((x) => x !== g) } } })
  alerta = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined)
  mockPost.mockReset().mockResolvedValue({ ventaId: 'b1', version: 7, message: 'Borrador creado.' })
  mockPut.mockReset().mockImplementation((_u: string, b: { version: number }) => Promise.resolve({ ventaId: 'b1', version: b.version + 1, message: 'ok' }))
  mockGet.mockReset().mockImplementation((url: string) => {
    if (url === '/api/v1/Ventas/b9') return Promise.resolve(ventaGuardada)
    if (url === '/api/v1/socios-comerciales/c7') return Promise.resolve(socio)
    if (url.startsWith('/api/v1/Productos/catalogo-stock')) return Promise.resolve({ items: [pala], hasNextPage: false })
    return Promise.resolve(url.includes('dias-entrega') ? TODOS : url.includes('feriados') ? [] : undefined)
  })
  mockDims.mockReturnValue({ width: 360, height: 800, scale: 2, fontScale: 1 })
  useAuthStore.setState({ user: { id: 'u1', roles: ['Vendedor'], permissions: [], maxDescuentoPorcentaje: 10 } as never })
  useCarritoVenta.setState({ lineas: [] })
})
afterEach(() => jest.restoreAllMocks())

describe('salir de la venta: una sola regla para el atrás de Android y la flecha (S2)', () => {
  it('regla 1: en un paso posterior al primero, atrás va un paso atrás y no pregunta', async () => {
    await alCarrito()
    await userEvent.press(screen.getByRole('button', { name: 'Continuar a entrega' }))
    await screen.findByText('Paso 4 de 4')
    atrasDeAndroid()
    expect(await screen.findByText('Paso 3 de 4')).toBeTruthy()
    await userEvent.press(screen.getByRole('button', { name: 'Continuar a entrega' }))
    await flecha()
    expect(await screen.findByText('Paso 3 de 4')).toBeTruthy()
    atrasDeAndroid()
    expect(await screen.findByText('Paso 2 de 4')).toBeTruthy()
    expect(titulos()).not.toContain(SALIR)
    expect(mockBack).not.toHaveBeenCalled()
  })

  it('regla 2: en el primer paso con datos, el atrás de Android pregunta una vez; la flecha también', async () => {
    await soloElCliente()
    atrasDeAndroid()
    expect(titulos()).toEqual([SALIR])
    expect(mockBack).not.toHaveBeenCalled()
    alerta.mockClear()
    await flecha()
    await waitFor(() => expect(titulos()).toEqual([SALIR]))
    expect(mockBack).not.toHaveBeenCalled()
  })

  it('regla 2: sin datos (todavía sin cliente) sale sin preguntar', async () => {
    pantalla()
    expect(screen.getByText('Paso 1 de 4')).toBeTruthy()
    expect(oyentes.map((f) => f()).some(Boolean)).toBe(false)
    expect(titulos()).toEqual([])
  })

  it('regla 3: un borrador guardado que se reabrió y no se tocó también pregunta al salir', async () => {
    retomada()
    await screen.findByText('Paso 3 de 4')
    atrasDeAndroid()
    expect(titulos()).toEqual([SALIR])
    alerta.mockClear()
    await flecha()
    await waitFor(() => expect(titulos()).toEqual([SALIR]))
    expect(mockBack).not.toHaveBeenCalled()
  })

  it('regla 4: Descartar borra el borrador y todo lo cargado, y sale; reabrir parte vacío en el paso 1', async () => {
    await soloElCliente()
    await waitFor(() => expect(leerBorrador(CLAVE_VENTA_EN_CURSO)).toBeTruthy())
    atrasDeAndroid()
    await act(async () => { botones().Descartar.onPress() })
    await waitFor(() => expect(mockBack).toHaveBeenCalledTimes(1))
    expect(leerBorrador(CLAVE_VENTA_EN_CURSO)).toBeNull()
    expect(useCarritoVenta.getState().lineas).toEqual([])
    expect(alTerminar).toHaveBeenCalledTimes(1)
    // La pantalla queda montada en el cajón: sin cliente guardado en ella, vuelve al paso 1.
    expect(screen.getByText('Paso 1 de 4')).toBeTruthy()
  })

  it('regla 4: lo guardado de antes no hace volver al cliente tras Descartar', async () => {
    guardarBorrador(CLAVE_VENTA_EN_CURSO, { ventaId: 'b9', tipo: 'Presupuesto' })
    pantalla()
    await screen.findByText('Paso 3 de 4')
    atrasDeAndroid()
    await act(async () => { botones().Descartar.onPress() })
    await waitFor(() => expect(mockBack).toHaveBeenCalledTimes(1))
    expect(leerBorrador(CLAVE_VENTA_EN_CURSO)).toBeNull()
    expect(mockPost).toHaveBeenCalledWith('/api/v1/Ventas/b9/descartar-borrador', expect.anything())
  })
})

describe('el resumen que muestra el aviso de salida de la venta', () => {
  it('lleva el tipo, la dirección del cliente, los productos, el total estimado y desde dónde se retoma', async () => {
    let pedido: PedidoDeAviso | undefined
    const soltar = registrarAnfitrionDeAviso((p) => { pedido = p })
    try {
      await alCarrito()
      atrasDeAndroid()
      await screen.findByText('Paso 2 de 4')
      atrasDeAndroid()
      expect(pedido?.acciones.resumen?.()).toEqual({ etiqueta: 'Venta · Pedido', principal: 'Tarantino 1898', detalle: '1 producto', monto: 2496, retomaEn: 'Ventas' })
    } finally { soltar() }
  })
})
