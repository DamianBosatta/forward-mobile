import { Alert } from 'react-native'
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { useAuthStore } from '@/core/auth/store/auth.store'
import { DEPOSITO_CENTRAL_ID } from '@/core/constants/depositos'
import type { AltaVenta } from '@/features/venta-nueva/lib/payload'
import { producto } from '@/features/venta-nueva/__testing__/producto'

const mockDisco = new Map<string, string>()
jest.mock('@/core/utils/storage', () => ({
  storage: {
    set: (k: string, v: string) => mockDisco.set(k, v),
    getString: (k: string) => mockDisco.get(k),
    remove: (k: string) => mockDisco.delete(k),
  },
  zustandStorage: { setItem: () => undefined, getItem: () => null, removeItem: () => undefined },
}))
jest.mock('@react-native-community/netinfo', () => ({ addEventListener: jest.fn(() => () => undefined) }))
const mockGet = jest.fn()
jest.mock('@/core/api/client', () => ({ ...jest.requireActual('@/core/api/client'), api: { get: (...a: unknown[]) => mockGet(...a) } }))
// El stock en vivo no abre una conexión de verdad: el test dispara la conexión a mano.
const mockHub: { oyentes: Set<{ alConectar: () => void; alEstado: (v: boolean) => void }>; cantidades: boolean } = { oyentes: new Set(), cantidades: true }
jest.mock('@/core/realtime/stockEnVivo', () => ({
  ...jest.requireActual('@/core/realtime/stockEnVivo'),
  gestorStock: {
    suscribir: (_ids: string[], o: never) => { mockHub.oyentes.add(o); return () => mockHub.oyentes.delete(o) },
    reintentar: jest.fn(),
    enVivo: () => false,
    veCantidades: () => mockHub.cantidades,
  },
}))
const mockPush = jest.fn()
jest.mock('expo-router', () => ({ useRouter: () => ({ push: mockPush }) }))

import NetInfo from '@react-native-community/netinfo'
import { cambiarEstado, encolarVenta, leerCola } from '../lib/cola'
import * as envio from '../lib/enviar'
import * as invalidaciones from '@/libs/api-client/invalidaciones'
import { avisoDeTope } from '@/core/utils/colasSinSenal'
import { PendientesDeEnviar } from '../components/PendientesDeEnviar'

const alta: AltaVenta = {
  clienteId: 'c1', depositoId: DEPOSITO_CENTRAL_ID, tipoOperacion: 2, metodoEntrega: 1, entregaInmediata: false,
  descuentoGeneral: 0, items: [{ productoId: 'p1', cantidad: 6, descuentoPorcentaje: 0 }], claveIdempotencia: 'mobile-p1',
}
const montar = () => render(<QueryClientProvider client={new QueryClient()}><PendientesDeEnviar /></QueryClientProvider>)

const conectar = () => act(() => mockHub.oyentes.forEach((o) => { o.alEstado(true); o.alConectar() }))
const catalogo = (disponible: number) => mockGet.mockResolvedValue({ items: [producto({ id: 'p1', nombre: 'Producto X', disponible })], hasNextPage: false })
beforeEach(() => { mockDisco.clear(); mockPush.mockReset(); mockGet.mockReset(); catalogo(50); mockHub.cantidades = true; mockHub.oyentes.clear(); useAuthStore.setState({ user: { id: 'u1' } as never }) })

it('sin ventas en el teléfono no dibuja nada', () => {
  expect(montar().toJSON()).toBeNull()
})

it('con solo ventas ya enviadas no dibuja nada', () => {
  encolarVenta('u1', { alta, cliente: { razonSocial: 'Almacén Luis' } as never, visto: { total: 600, precios: { p1: 100 } } })
  cambiarEstado('u1', 'mobile-p1', { tipo: 'enviada', ventaId: 'v9', codigo: 'A1', estado: null })
  expect(montar().toJSON()).toBeNull()
})

it('con ventas del usuario muestra el bloque "Pendientes de enviar" con la venta que espera', () => {
  encolarVenta('u1', { alta, cliente: { razonSocial: 'Almacén Luis' } as never, visto: { total: 600, precios: { p1: 100 } } })
  montar()
  expect(screen.getByText('Pendientes de enviar (1)')).toBeTruthy()
  expect(screen.getByText('En cola')).toBeTruthy()
})

it('RED-05: una venta detenida por el tope muestra el aviso y «Enviar ahora» la vuelve a la cola desde su fase, con la misma clave', async () => {
  const v = encolarVenta('u1', { alta, cliente: { razonSocial: 'Almacén Luis' } as never, visto: { total: 600, precios: { p1: 100 } } })
  const aviso = avisoDeTope('Tocá «Enviar ahora» para probar de nuevo.')
  cambiarEstado('u1', v.clave, { tipo: 'revisar', mensaje: aviso, fase: { paso: 'altaEnviada' } })
  montar()
  expect(screen.getByText(aviso)).toBeTruthy()
  fireEvent.press(screen.getByText('Enviar ahora'))
  await waitFor(() => expect(leerCola('u1')[0].estado).toMatchObject({ tipo: 'esperando', fase: { paso: 'altaEnviada' } }))
  expect(leerCola('u1')[0].alta.claveIdempotencia).toBe('mobile-p1')
})

it.each([
  ['completa', 'u1', 1],
  ['vacia', 'u1', 0],
  ['sinSenal', 'u1', 0],
  ['completa', 'otro', 0],
] as const)('«Enviar ahora» con la ronda %s y al terminar el usuario %s refresca lo de ventas %i veces', async (resultado, alTerminar, veces) => {
  let terminar!: (r: envio.ResultadoRonda) => void
  const ronda = jest.spyOn(envio, 'enviarPendientes').mockReturnValue(new Promise((r) => { terminar = r }))
  const invalidar = jest.spyOn(invalidaciones, 'invalidarPorCambioDeVenta').mockResolvedValue(undefined as never)
  encolarVenta('u1', { alta, cliente: { razonSocial: 'Almacén Luis' } as never, visto: { total: 600, precios: { p1: 100 } } })
  montar()
  fireEvent.press(screen.getByText('Enviar ahora'))
  act(() => useAuthStore.setState({ user: { id: alTerminar } as never }))
  await act(async () => { terminar(resultado) })
  expect(invalidar).toHaveBeenCalledTimes(veces)
  invalidar.mockRestore()
  ronda.mockRestore()
})

it('no muestra las ventas de otro usuario', () => {
  encolarVenta('otro', { alta, cliente: {}, visto: { total: 600, precios: { p1: 100 } } })
  expect(montar().toJSON()).toBeNull()
})

it('tocar una que ya era otra venta abre esa venta; una rechazada no va a ningún lado', () => {
  const visto = { total: 600, precios: { p1: 100 } }
  encolarVenta('u1', { alta, cliente: { razonSocial: 'Almacén Luis' } as never, visto })
  cambiarEstado('u1', 'mobile-p1', { tipo: 'revisar', mensaje: 'Este borrador ya se convirtió en la venta A00419.', ventaId: 'v9' })
  encolarVenta('u1', { alta: { ...alta, claveIdempotencia: 'mobile-p2' }, cliente: { razonSocial: 'Kiosco Beto' } as never, visto })
  cambiarEstado('u1', 'mobile-p2', { tipo: 'revisar', mensaje: 'Sin stock.' })
  montar()
  expect(screen.getByText('Este borrador ya se convirtió en la venta A00419.')).toBeTruthy()
  fireEvent.press(screen.getByText(/Kiosco/))
  expect(mockPush).not.toHaveBeenCalled()
  fireEvent.press(screen.getByText(/Almac/))
  expect(mockPush).toHaveBeenCalledWith('/(tabs)/ventas/v9')
})

it('tocar una venta ya enviada abre su detalle', () => {
  encolarVenta('u1', { alta, cliente: { razonSocial: 'Almacén Luis' } as never, visto: { total: 600, precios: { p1: 100 } } })
  cambiarEstado('u1', 'mobile-p1', { tipo: 'enviada', ventaId: 'v9', codigo: 'A1', estado: null })
  // El bloque solo se ve con algo pendiente: otra venta que todavía espera.
  encolarVenta('u1', { alta: { ...alta, claveIdempotencia: 'mobile-p2' }, cliente: { razonSocial: 'Kiosco Beto' } as never, visto: { total: 600, precios: { p1: 100 } } })
  montar()
  fireEvent.press(screen.getByText(/Almac/))
  expect(mockPush).toHaveBeenCalledWith('/(tabs)/ventas/v9')
})

describe('al reconectar: líneas de la cola que cambiaron (S3)', () => {
  const encolar = () => encolarVenta('u1', { alta, cliente: { razonSocial: 'Almacén Luis' } as never, visto: { total: 600, precios: { p1: 100 } } })

  it('avisa qué líneas de las ventas guardadas ya no alcanzan, y la venta sigue en la cola para enviarse', async () => {
    catalogo(2)
    encolar()
    montar()
    conectar()
    expect(await screen.findByText(/Quedan 2 de Producto X \(la venta guardada lleva 6\)/)).toBeTruthy()
    expect(screen.getByText('En cola')).toBeTruthy()
  })

  it('si el stock alcanza no avisa nada', async () => {
    encolar()
    montar()
    conectar()
    await waitFor(() => expect(mockGet).toHaveBeenCalled())
    expect(screen.queryByText(/Quedan/)).toBeNull()
  })

  it('un usuario que no ve cantidades no recibe avisos con números inventados', async () => {
    mockHub.cantidades = false
    catalogo(0)
    encolar()
    montar()
    conectar()
    await waitFor(() => expect(mockGet).toHaveBeenCalled())
    expect(screen.queryByText(/stock/i)).toBeNull()
  })

  it('un usuario que no ve cantidades y no puede vender el producto recibe el aviso, sin cantidades', async () => {
    mockHub.cantidades = false
    mockGet.mockResolvedValue({ items: [producto({ id: 'p1', nombre: 'Producto X', disponible: 0, puedeVenderse: false })], hasNextPage: false })
    encolar()
    montar()
    conectar()
    expect(await screen.findByText(/Producto X se quedó sin stock \(la venta guardada lleva 6\)/)).toBeTruthy()
  })

  it('al (re)conectar vuelve a pedir el catálogo para comparar con el stock de ahora', async () => {
    encolar()
    montar()
    await waitFor(() => expect(mockGet).toHaveBeenCalledTimes(1))
    catalogo(1)
    conectar()
    expect(await screen.findByText(/Quedan 1 de Producto X \(la venta guardada lleva 6\)/)).toBeTruthy()
  })
})

describe('RED-03: alcanzabilidad desconocida no es sin señal', () => {
  const avisar = (estado: { isConnected: boolean | null; isInternetReachable: boolean | null }) =>
    (NetInfo.addEventListener as jest.Mock).mockImplementationOnce((cb: (e: unknown) => void) => { cb(estado); return () => undefined })

  it('con la conexión sin confirmar (isInternetReachable null) no muestra el aviso ni deshabilita «Enviar ahora»', () => {
    avisar({ isConnected: true, isInternetReachable: null })
    encolarVenta('u1', { alta, cliente: { razonSocial: 'Almacén Luis' } as never, visto: { total: 600, precios: { p1: 100 } } })
    montar()
    expect(screen.queryByText(/^Sin señal/)).toBeNull()
    expect(screen.getByText('Enviar ahora')).toBeTruthy()
  })

  it('con la red caída afirmada sí muestra el aviso', () => {
    avisar({ isConnected: false, isInternetReachable: false })
    encolarVenta('u1', { alta, cliente: { razonSocial: 'Almacén Luis' } as never, visto: { total: 600, precios: { p1: 100 } } })
    montar()
    expect(screen.getByText(/^Sin señal/)).toBeTruthy()
  })
})

describe('RED-R3-01: descartar una venta rechazada por el servidor', () => {
  const rechazada = () => {
    const v = encolarVenta('u1', { alta, cliente: { razonSocial: 'Almacén Luis' } as never, visto: { total: 600, precios: { p1: 100 } } })
    cambiarEstado('u1', v.clave, { tipo: 'revisar', mensaje: 'El servidor la rechazó.' })
    return v
  }

  it('«Descartar» pide confirmación y, al confirmar, saca la venta solo del teléfono', () => {
    const alerta = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined)
    rechazada()
    montar()
    fireEvent.press(screen.getByText('Descartar'))
    expect(alerta).toHaveBeenCalledTimes(1)
    expect(leerCola('u1')).toHaveLength(1) // todavía no: falta confirmar
    const botones = alerta.mock.calls[0][2] as { text: string; onPress?: () => void }[]
    act(() => botones.find((b) => b.text === 'Descartar')!.onPress!())
    expect(leerCola('u1')).toHaveLength(0)
    alerta.mockRestore()
  })

  it('Cancelar en la confirmación deja la venta en la cola', () => {
    const alerta = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined)
    rechazada()
    montar()
    fireEvent.press(screen.getByText('Descartar'))
    const botones = alerta.mock.calls[0][2] as { text: string; onPress?: () => void }[]
    botones.find((b) => b.text === 'Cancelar')!.onPress?.()
    expect(leerCola('u1')).toHaveLength(1)
    alerta.mockRestore()
  })

  it('RED-R4B-01: una venta en Borradores (ya existe en el servidor) no tiene «Descartar»', () => {
    const v = encolarVenta('u1', { alta, cliente: { razonSocial: 'Almacén Luis' } as never, visto: { total: 600, precios: { p1: 100 } } })
    cambiarEstado('u1', v.clave, { tipo: 'enBorradores', ventaId: 'v7', totalServidor: 700 } as never)
    montar()
    expect(screen.getByText('En Borradores')).toBeTruthy()
    expect(screen.queryByText('Descartar')).toBeNull()
  })

  it('una venta que solo espera señal no tiene «Descartar»', () => {
    encolarVenta('u1', { alta, cliente: { razonSocial: 'Almacén Luis' } as never, visto: { total: 600, precios: { p1: 100 } } })
    montar()
    expect(screen.queryByText('Descartar')).toBeNull()
  })
})
