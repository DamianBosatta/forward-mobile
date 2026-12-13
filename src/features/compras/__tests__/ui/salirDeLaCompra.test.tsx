import React from 'react'
import { Alert, BackHandler } from 'react-native'
import { act, render, screen, userEvent, waitFor } from '@testing-library/react-native'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { CompraNueva, CLAVE_COMPRA_EN_CURSO } from '../../components/CompraNueva'
import { DEPOSITO_CENTRAL_ID } from '@/core/constants/depositos'
import { useAuthStore } from '@/features/auth/store/auth.store'
import { storage } from '@/core/utils/storage'
import { guardarBorrador, leerBorrador } from '@/core/borradores/almacen'
import { registrarAnfitrionDeAviso, type PedidoDeAviso } from '@/core/borradores/salidaConTrabajo'

// El atrás de Android y la flecha de la barra pasan por el hook real (S2): acá se prueba la regla de salida de la compra.
jest.unmock('@/core/hooks/useCambiosSinGuardar')
jest.mock('expo-router/react-navigation', () => ({
  usePreventRemove: () => jest.fn(),
  useFocusEffect: (cb: () => void | (() => void)) => require('react').useEffect(() => {
    let limpiar = cb()
    const volver = () => { limpiar?.(); limpiar = cb() }
    mockEnfocables.add(volver)
    return () => { mockEnfocables.delete(volver); limpiar?.() }
  }, [cb]),
}))
const mockEnfocables = new Set<() => void>()
/** Pierde y recupera el foco sin desmontar: la pantalla del cajón vuelve a abrirse con la misma instancia. */
const reenfocar = () => act(() => { [...mockEnfocables].forEach((f) => f()) })
const mockBack = jest.fn()
jest.mock('expo-router', () => ({
  router: { back: (...a: unknown[]) => mockBack(...a) },
  useRouter: () => ({ push: jest.fn(), replace: jest.fn(), back: (...a: unknown[]) => mockBack(...a) }),
}))
const mockGet = jest.fn()
const mockPost = jest.fn()
const mockPut = jest.fn()
jest.mock('@/core/realtime/stockEnVivo', () => require('@/features/compras/__testing__/mockGestorStock').mockStockEnVivo())
jest.mock('@/core/api/client', () => ({
  api: { get: (...a: unknown[]) => mockGet(...a), post: (...a: unknown[]) => mockPost(...a), put: (...a: unknown[]) => mockPut(...a), postConSobre: jest.fn() },
  API_URL: 'x',
}))
jest.mock('@/core/auth/RequirePermission', () => ({ usePermissions: () => ({ canDo: () => true }) }))
jest.mock('@/core/utils/useNetworkStatus', () => ({ useNetworkStatus: () => ({ isConnected: true }) }))
jest.setTimeout(20000)

const ESPERA = { timeout: 3000 }
const SALIR = '¿Querés guardar antes de salir?'
const COMPLETO = { id: 'p1', razonSocial: 'Insumos del Sur SA', requiereCompletar: false }
let oyentes: Array<() => boolean> = []
let alerta: jest.SpyInstance
/** El atrás de Android: manda el último oyente que lo atiende, como el sistema. */
const atrasDeAndroid = () => act(() => { [...oyentes].reverse().some((f) => f()) })
const titulos = () => alerta.mock.calls.map((c) => c[0])
const botones = () => Object.fromEntries(alerta.mock.calls[0][2]!.map((b: { text: string }) => [b.text, b])) as Record<string, { onPress: () => void }>
const flecha = () => userEvent.press(screen.getByRole('button', { name: 'Volver' }))
const pantalla = () => render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><CompraNueva /></QueryClientProvider>)

beforeEach(() => {
  jest.clearAllMocks()
  storage.clearAll()
  oyentes = []
  jest.spyOn(BackHandler, 'addEventListener').mockImplementation((_e, f) => { const g = f as () => boolean; oyentes.push(g); return { remove: () => { oyentes = oyentes.filter((x) => x !== g) } } })
  alerta = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined)
  useAuthStore.setState({ user: { id: 'u1', roles: ['Comprador'], permissions: [] } as never })
  mockGet.mockImplementation((url: string) => {
    if (url.startsWith('/api/v1/socios-comerciales?')) return Promise.resolve({ items: [COMPLETO], totalCount: 1 })
    if (url.startsWith('/api/v1/socios-comerciales/')) return Promise.resolve({ id: 'p1', razonSocial: 'Insumos del Sur SA', condicionesDeCompraFaltantes: [] })
    if (url.startsWith('/api/v1/Productos/catalogo-stock?')) return Promise.resolve({ items: [{ id: 'pr1', nombre: 'Balde Nuvia 10L' }], page: 1, totalCount: 1, hasNextPage: false })
    if (url === '/api/v1/Productos/pr1') return Promise.resolve({ id: 'pr1', precioCompraBase: 1020 })
    if (url === '/api/v1/Depositos') return Promise.resolve([{ id: DEPOSITO_CENTRAL_ID, nombre: 'Depósito Central' }])
    if (url === '/api/v1/Compras/c1') {
      return Promise.resolve({ id: 'c1', version: 11, proveedorId: 'p1', depositoId: DEPOSITO_CENTRAL_ID, gastosOperativos: 0, subtotalBrutoAmount: 0, descuentoTotalAmount: 0, detalles: [] })
    }
    return Promise.reject(new Error(`GET inesperado ${url}`))
  })
  mockPost.mockImplementation((url: string) => Promise.resolve(url === '/api/v1/Compras/borradores' ? { compraId: 'c1', version: 10, message: 'ok' } : true))
  let v = 10
  mockPut.mockImplementation(() => Promise.resolve({ compraId: 'c1', version: ++v, message: 'ok' }))
})
afterEach(() => jest.restoreAllMocks())

/** Proveedor elegido y en los productos (paso 2): el primer paso de una compra nueva con borrador. */
async function soloElProveedor() {
  pantalla()
  await userEvent.press(await screen.findByRole('radio', { name: 'Insumos del Sur SA' }, ESPERA))
  await waitFor(() => expect(screen.getByRole('button', { name: 'Continuar a productos' })).toBeEnabled(), ESPERA)
  await userEvent.press(screen.getByRole('button', { name: 'Continuar a productos' }))
  await screen.findByText('Paso 2 de 4', {}, ESPERA)
}
async function alCarrito() {
  await soloElProveedor()
  await userEvent.press(await screen.findByRole('button', { name: 'Agregar Balde Nuvia 10L' }, ESPERA))
  await screen.findByText(/por unidad/, {}, ESPERA)
  await userEvent.press(screen.getByRole('button', { name: 'Ver compra' }))
  await screen.findByText('Paso 3 de 4', {}, ESPERA)
}

describe('salir de la compra: una sola regla para el atrás de Android y la flecha (S2)', () => {
  it('regla 1: en un paso posterior al primero, atrás va un paso atrás y no pregunta', async () => {
    await alCarrito()
    await userEvent.press(screen.getByRole('button', { name: 'Continuar' }))
    await screen.findByText('Paso 4 de 4', {}, ESPERA)
    atrasDeAndroid()
    expect(await screen.findByText('Paso 3 de 4', {}, ESPERA)).toBeTruthy()
    await userEvent.press(screen.getByRole('button', { name: 'Continuar' }))
    await flecha()
    expect(await screen.findByText('Paso 3 de 4', {}, ESPERA)).toBeTruthy()
    atrasDeAndroid()
    expect(await screen.findByText('Paso 2 de 4', {}, ESPERA)).toBeTruthy()
    expect(titulos()).toEqual([])
    expect(mockBack).not.toHaveBeenCalled()
  })

  it('regla 2: en el primer paso con datos, el atrás de Android pregunta una vez; la flecha también', async () => {
    await soloElProveedor()
    await waitFor(() => expect(leerBorrador(CLAVE_COMPRA_EN_CURSO)).toBeTruthy(), ESPERA)
    atrasDeAndroid()
    expect(titulos()).toEqual([SALIR])
    expect(mockBack).not.toHaveBeenCalled()
    alerta.mockClear()
    await flecha()
    await waitFor(() => expect(titulos()).toEqual([SALIR]))
    expect(mockBack).not.toHaveBeenCalled()
  })

  it('regla 2: sin datos (todavía sin proveedor) sale sin preguntar', async () => {
    pantalla()
    await screen.findByRole('radio', { name: 'Insumos del Sur SA' }, ESPERA)
    expect(oyentes.map((f) => f()).some(Boolean)).toBe(false)
    expect(titulos()).toEqual([])
  })

  it('regla 3: un borrador guardado que se reabrió y no se tocó también pregunta al salir', async () => {
    guardarBorrador(CLAVE_COMPRA_EN_CURSO, { compraId: 'c1' })
    pantalla()
    await screen.findByText('Paso 2 de 4', {}, ESPERA)
    await waitFor(() => expect(mockGet).toHaveBeenCalledWith('/api/v1/Compras/c1'), ESPERA)
    atrasDeAndroid()
    expect(titulos()).toEqual([SALIR])
    alerta.mockClear()
    await flecha()
    await waitFor(() => expect(titulos()).toEqual([SALIR]))
    expect(mockBack).not.toHaveBeenCalled()
  })

  it('regla 3: guardado con Guardar y vuelto a abrir sin tocar nada (misma pantalla del cajón), vuelve a preguntar', async () => {
    await soloElProveedor()
    await waitFor(() => expect(leerBorrador(CLAVE_COMPRA_EN_CURSO)).toBeTruthy(), ESPERA)
    atrasDeAndroid()
    expect(titulos()).toEqual([SALIR])
    await act(async () => { botones().Guardar.onPress() })
    await waitFor(() => expect(mockBack).toHaveBeenCalledTimes(1))
    alerta.mockClear()
    mockBack.mockClear()
    reenfocar()
    atrasDeAndroid()
    expect(titulos()).toEqual([SALIR])
    expect(mockBack).not.toHaveBeenCalled()
  })

  it('regla 4: Descartar borra el borrador y todo lo cargado, y sale; reabrir parte vacío en el paso 1', async () => {
    await alCarrito()
    atrasDeAndroid()
    await screen.findByText('Paso 2 de 4', {}, ESPERA)
    atrasDeAndroid()
    await act(async () => { botones().Descartar.onPress() })
    await waitFor(() => expect(mockBack).toHaveBeenCalledTimes(1), ESPERA)
    expect(mockPost.mock.calls.filter(([u]) => String(u).endsWith('/Compras/c1/descartar-borrador'))).toHaveLength(1)
    expect(leerBorrador(CLAVE_COMPRA_EN_CURSO)).toBeNull()
    // La pantalla no se desmonta sola con la ruta: queda sin proveedor ni productos, pidiendo proveedor otra vez.
    expect(await screen.findByRole('radio', { name: 'Insumos del Sur SA' }, ESPERA)).toBeTruthy()
    expect(screen.queryByText('Paso 2 de 4')).toBeNull()
  })
})

describe('el resumen que muestra el aviso de salida de la compra', () => {
  it('lleva la etiqueta, el proveedor, los productos, el total y desde dónde se retoma', async () => {
    let pedido: PedidoDeAviso | undefined
    const soltar = registrarAnfitrionDeAviso((p) => { pedido = p })
    try {
      await alCarrito()
      atrasDeAndroid()
      await screen.findByText('Paso 2 de 4', {}, ESPERA)
      atrasDeAndroid()
      expect(pedido?.acciones.resumen?.()).toEqual({ etiqueta: 'Compra', principal: 'Insumos del Sur SA', detalle: '1 producto', monto: 1020, retomaEn: 'Compras' })
    } finally { soltar() }
  })
})
