import React from 'react'
import { render, screen, userEvent, waitFor, within } from '@testing-library/react-native'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { DEPOSITO_CENTRAL_ID } from '@/core/constants/depositos'
import { useAuthStore } from '@/features/auth/store/auth.store'
import { storage } from '@/core/utils/storage'
import { cambiarJornada } from '@/features/jornada/lib/estadoJornada'
import { useUiJornada } from '@/features/jornada/lib/uiJornada'
import { VentaNuevaPantalla } from '../components/VentaNuevaPantalla'
import { useCarritoVenta } from '../hooks/useCarritoVenta'
import { borrarCarritoSinBorrador, leerCarritoSinBorrador, type CarritoSinBorrador } from '../hooks/useBorradorVenta'
import { producto } from '../__testing__/producto'

/**
 * MR-02 (audit 11): the cart built without signal before its draft exists survives the app being killed. When a new sale
 * opens with no draft and a saved cart exists, cliente, header and lines come back; products no longer in the catalog
 * are dropped and the seller is told.
 */
const mockGet = jest.fn()
const mockPost = jest.fn()
const mockPut = jest.fn()
jest.mock('@/core/api/client', () => ({
  ...jest.requireActual('@/core/api/client'),
  api: { get: (...a: unknown[]) => mockGet(...a), post: (...a: unknown[]) => mockPost(...a), put: (...a: unknown[]) => mockPut(...a) },
}))
const mockDims = jest.fn()
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({ __esModule: true, default: () => mockDims() }))
jest.mock('expo-router', () => ({ useRouter: () => ({ push: jest.fn(), back: jest.fn(), replace: jest.fn() }) }))
jest.mock('expo-secure-store', () => ({ setItemAsync: jest.fn(), getItemAsync: jest.fn() }))
// La lista de clientes tiene sus tests: acá solo se ve que la venta todavía no tiene cliente y se elige a Abel a mano.
jest.mock('../components/ElegirClienteVenta', () => ({
  ElegirClienteVenta: ({ onElegir }: { onElegir: (c: unknown) => void }) => {
    const { Pressable: P, Text: T } = require('react-native')
    return <P accessibilityRole="button" onPress={() => onElegir(mockSocio)}><T>Elegí el cliente</T></P>
  },
}))

jest.setTimeout(20000)

const pala = producto({ precioVenta: 2600 })
const mockSocio = { id: 'c7', direccion: 'Tarantino 1898', nombreFantasia: 'Autoservicio Abel', razonSocial: 'Abel SRL' }
const socio = mockSocio
/** Sin señal: la ficha del cliente no llega (y no estaba en el teléfono). */
const fichaSinSenal = () => mockGet.mockImplementation((url: string) => url.startsWith('/api/v1/socios-comerciales/')
  ? Promise.reject(new TypeError('Network request failed'))
  : url.startsWith('/api/v1/Productos/catalogo-stock') ? catalogo() : Promise.resolve(undefined))
const guardado: CarritoSinBorrador = {
  clienteId: 'c7',
  tipoOperacion: 'Presupuesto',
  depositoId: DEPOSITO_CENTRAL_ID,
  valores: {
    descuentoGeneral: 5, metodoEntrega: 2, observaciones: 'Portón negro',
    items: [{ productoId: 'p1', cantidad: 3, descuentoPorcentaje: 10 }, { productoId: 'p-baja', cantidad: 1, descuentoPorcentaje: 0 }],
  },
  en: Date.now(),
}
const guardar = (c: CarritoSinBorrador) => storage.set('venta-nueva:carrito-sin-borrador:u1', JSON.stringify(c))
let catalogo: () => Promise<unknown>

function pantalla(props: React.ComponentProps<typeof VentaNuevaPantalla> = {}) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(<QueryClientProvider client={qc}><VentaNuevaPantalla {...props} /></QueryClientProvider>)
}

beforeEach(() => {
  mockDims.mockReturnValue({ width: 390, height: 800, scale: 2, fontScale: 1 })
  useAuthStore.setState({ user: { id: 'u1', roles: ['Vendedor'], permissions: [], maxDescuentoPorcentaje: 10 } as never })
  useCarritoVenta.setState({ lineas: [] })
  borrarCarritoSinBorrador()
  storage.remove('clientes-recientes:u1')
  cambiarJornada('u1', (e) => ({ ...e, requiere: false }))
  catalogo = () => Promise.resolve({ items: [pala], hasNextPage: false })
  // Sin señal: el borrador no nace (el POST queda en pausa).
  mockPost.mockReset().mockImplementation(() => new Promise(() => {}))
  mockPut.mockReset()
  mockGet.mockReset().mockImplementation((url: string) => {
    if (url === '/api/v1/socios-comerciales/c7') return Promise.resolve(socio)
    if (url.startsWith('/api/v1/Productos/catalogo-stock')) return catalogo()
    return Promise.resolve(undefined)
  })
})

describe('venta nueva: el carrito armado sin borrador vuelve al abrirla (MR-02)', () => {
  it('restaura cliente, cabecera y líneas desde el catálogo, saca lo que ya no está y lo avisa', async () => {
    guardar(guardado)
    pantalla()

    expect(await screen.findByText('Paso 3 de 4')).toBeTruthy()
    expect(within(screen.getByTestId('cliente-de-la-venta')).getByText('Tarantino 1898')).toBeTruthy()
    expect(useCarritoVenta.getState().lineas).toEqual([{ productoId: 'p1', producto: pala, cantidad: 3, descuentoPct: 10 }])
    expect(within(screen.getByRole('button', { name: 'Descuento a toda la venta' })).getByText('5 %')).toBeTruthy()
    expect(screen.getByText('Recuperamos la venta que estabas armando. 1 producto ya no está en el catálogo y lo sacamos.')).toBeTruthy()
    // Vuelve a pedir el borrador para ese cliente y tipo, y lo restaurado (sin lo que se sacó) sigue en el teléfono.
    await waitFor(() => expect(mockPost).toHaveBeenCalledWith('/api/v1/Ventas/borradores',
      { clienteId: 'c7', depositoId: DEPOSITO_CENTRAL_ID, tipoOperacion: 'Presupuesto', claveIdempotencia: expect.any(String) }))
    expect(leerCarritoSinBorrador()).toMatchObject({
      clienteId: 'c7', tipoOperacion: 'Presupuesto',
      valores: { descuentoGeneral: 5, metodoEntrega: 2, observaciones: 'Portón negro', items: [{ productoId: 'p1', cantidad: 3, descuentoPorcentaje: 10 }] },
    })
  })

  it('sin la ficha del cliente (sin señal), el cliente sale de los recientes del teléfono y la venta vuelve igual', async () => {
    guardar(guardado)
    storage.set('clientes-recientes:u1', JSON.stringify([socio]))
    fichaSinSenal()
    pantalla()

    expect(await screen.findByText('Paso 3 de 4')).toBeTruthy()
    expect(within(screen.getByTestId('cliente-de-la-venta')).getByText('Tarantino 1898')).toBeTruthy()
    expect(useCarritoVenta.getState().lineas).toEqual([{ productoId: 'p1', producto: pala, cantidad: 3, descuentoPct: 10 }])
  })

  it('sin la ficha y sin recientes, elegir a mano el mismo cliente trae lo guardado, no una venta vacía', async () => {
    guardar(guardado)
    fichaSinSenal()
    pantalla()

    await userEvent.press(await screen.findByRole('button', { name: 'Elegí el cliente' }))
    await userEvent.press(screen.getByRole('button', { name: /^Continuar a productos/ }))

    expect(await screen.findByText('Paso 3 de 4')).toBeTruthy()
    expect(useCarritoVenta.getState().lineas).toEqual([{ productoId: 'p1', producto: pala, cantidad: 3, descuentoPct: 10 }])
    await waitFor(() => expect(mockPost).toHaveBeenCalledWith('/api/v1/Ventas/borradores', expect.objectContaining({ clienteId: 'c7' })))
    expect(leerCarritoSinBorrador()?.valores.items).toEqual([{ productoId: 'p1', cantidad: 3, descuentoPorcentaje: 10 }])
  })

  it('sin jornada, volver a un presupuesto guardado eligiendo su cliente a mano no la pide (S1)', async () => {
    cambiarJornada('u1', (e) => ({ ...e, requiere: true, jornada: null }))
    useUiJornada.getState().limpiar()
    guardar(guardado)
    fichaSinSenal()
    pantalla()

    await userEvent.press(await screen.findByRole('button', { name: 'Elegí el cliente' }))
    await userEvent.press(screen.getByRole('button', { name: /^Continuar a productos/ }))

    expect(await screen.findByText('Paso 3 de 4')).toBeTruthy()
    expect(useUiJornada.getState().hojaVisible).toBe(false)
  })

  it('con el catálogo truncado, lo que no aparece en él no se saca ni se avisa como dado de baja: vuelve como se guardó', async () => {
    const balde = producto({ id: 'p-balde', nombre: 'Balde 10 L', precioVenta: 1800 })
    catalogo = () => Promise.resolve({ items: [pala, balde], hasNextPage: false })
    const primera = pantalla()
    await userEvent.press(await screen.findByRole('button', { name: 'Elegí el cliente' }))
    await userEvent.press(screen.getByRole('button', { name: /^Continuar a productos/ }))
    useCarritoVenta.setState({ lineas: [
      { productoId: 'p1', producto: pala, cantidad: 3, descuentoPct: 0 },
      { productoId: 'p-balde', producto: balde, cantidad: 2, descuentoPct: 0 },
    ] })
    // El guardado lo escribe la pantalla (sin señal el borrador no nace), no el test.
    await waitFor(() => expect(leerCarritoSinBorrador()?.valores.items).toHaveLength(2))
    primera.unmount()

    useCarritoVenta.setState({ lineas: [] })
    // Truncado: 20 páginas llenas y todavía hay más; el balde no llegó a bajarse.
    catalogo = () => Promise.resolve({ items: [pala], hasNextPage: true })
    mockPost.mockClear()
    pantalla()

    expect(await screen.findByText('Paso 3 de 4')).toBeTruthy()
    expect(useCarritoVenta.getState().lineas).toEqual([
      { productoId: 'p1', producto: pala, cantidad: 3, descuentoPct: 0 },
      { productoId: 'p-balde', producto: balde, cantidad: 2, descuentoPct: 0 },
    ])
    expect(screen.getByText('Balde 10 L')).toBeTruthy()
    expect(screen.queryByText(/ya no está/)).toBeNull()
    expect(screen.getByText('Recuperamos la venta que estabas armando.')).toBeTruthy()
    await waitFor(() => expect(mockPost).toHaveBeenCalledWith('/api/v1/Ventas/borradores', expect.objectContaining({ clienteId: 'c7' })))
    expect(leerCarritoSinBorrador()?.valores.items.map((i) => i.productoId)).toEqual(['p1', 'p-balde'])
  })

  it('sin catálogo todavía (sin señal y sin copia) no saca nada ni borra lo guardado: espera', async () => {
    guardar(guardado)
    catalogo = () => Promise.reject(new TypeError('Network request failed'))
    pantalla()

    await waitFor(() => expect(mockGet).toHaveBeenCalledWith(expect.stringMatching(/^\/api\/v1\/Productos\/catalogo-stock/), expect.anything()))
    await new Promise((r) => setTimeout(r, 500))
    expect(useCarritoVenta.getState().lineas).toEqual([])
    expect(screen.queryByText(/ya no está en el catálogo/)).toBeNull()
    expect(mockPost).not.toHaveBeenCalled()
    expect(leerCarritoSinBorrador()?.valores.items).toHaveLength(2)
  })

  it('con un cliente elegido de antemano (?clienteId=) no restaura lo guardado', async () => {
    guardar(guardado)
    mockGet.mockImplementation((url: string) => {
      if (url === '/api/v1/socios-comerciales/c9') return Promise.resolve({ ...socio, id: 'c9', direccion: 'Mitre 10' })
      if (url === '/api/v1/socios-comerciales/c7') return Promise.resolve(socio)
      if (url.startsWith('/api/v1/Productos/catalogo-stock')) return catalogo()
      return Promise.resolve(undefined)
    })
    pantalla({ clienteId: 'c9' })

    await waitFor(() => expect(mockPost).toHaveBeenCalledWith('/api/v1/Ventas/borradores', expect.objectContaining({ clienteId: 'c9' })))
    expect(useCarritoVenta.getState().lineas).toEqual([])
    expect(screen.queryByText(/Recuperamos la venta/)).toBeNull()
  })
})
