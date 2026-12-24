import React from 'react'
import { onlineManager, QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, fireEvent, render, screen, userEvent } from '@testing-library/react-native'
import { useAuthStore } from '@/features/auth/store/auth.store'
import { useHojaRutaGuardada } from '@/features/logistica/store/hojaRutaGuardada.store'
import { useLogisticaStore } from '@/features/logistica/store/logistica.store'
import { useParadasPospuestas } from '@/features/logistica/store/paradasPospuestas.store'
import { conTema } from '@/core/ui/fw/__testing__/tema'
import { storage } from '@/core/utils/storage'
import { confirmarEntrega, noSumarOtroCobro } from '@/features/logistica/__testing__/confirmar'
import { leerCola } from '../cola'
import { encolarPosponer } from '../cola/encolarPosponer'
import ConsolaChoferScreen from '../../../../app/(tabs)/logistica/consola'

/** "Volver más tarde" in the real console: it moves the stop at once and leaves one action for the office in the queue. */

const mockGet = jest.fn()
const mockPost = jest.fn()
jest.mock('@/core/api/client', () => ({
  ...jest.requireActual('@/core/api/client'),
  API_URL: 'http://api.test',
  api: { get: (url: string) => mockGet(url), post: (url: string, body?: unknown) => mockPost(url, body) },
}))
jest.mock('expo-router', () => ({
  useRouter: () => ({ replace: jest.fn(), push: jest.fn() }),
  useLocalSearchParams: () => ({}),
}))
jest.mock('expo-router/react-navigation', () => ({
  usePreventRemove: () => jest.fn(),
  useNavigation: () => ({ dispatch: jest.fn() }),
  DrawerActions: { openDrawer: jest.fn() },
  useFocusEffect: (cb: () => void) => { require('react').useEffect(cb, []) },
}))
jest.mock('@/features/logistica/components/PedidoDetalleModal', () => ({ PedidoDetalleModal: () => null }))
jest.mock('@/features/pedidos/lib/sharePdf', () => ({ sharePdf: jest.fn() }))
jest.mock('expo-camera', () => ({ CameraView: () => null, useCameraPermissions: () => [{ granted: false, canAskAgain: true }, jest.fn()] }))

const entrega = (id: string, orden: number, direccion: string, estado = 1) => ({
  id, ventaId: `v-${id}`, orden, direccion, clienteNombre: `Cliente ${id}`, telefono: '', cantidadBultos: 1, latitud: 0, longitud: 0, estado, montoTotal: 1000,
})
const COBRO = { id: 'pc1', clienteId: 'c1', clienteNombre: 'Don Pepe', direccion: 'Av. Cobro 2', orden: 2, estado: 1, montoAcordado: 85000, deudaCliente: 120000 }
const hoja = (o: Record<string, unknown> = {}) => ({
  id: 'h1', choferId: 'u1', choferNombre: 'Carlos', vehiculoId: 'x', vehiculoPatente: 'AB 123 CD', estado: 2,
  fechaSalida: '2026-10-07T11:00:00Z', rutaCalculada: true, distanciaTotalMetros: 0, exigeFotoRemitoAlEntregar: false,
  detalles: [entrega('p1', 1, 'Calle A 1'), entrega('p3', 3, 'Calle C 3')], paradasCobro: [COBRO], ...o,
})

function pintar(h: unknown = hoja()) {
  useAuthStore.setState({
    user: { id: 'u1', username: 'c', nombre: 'Carlos', apellido: 'C', roles: [], permissions: [{ module: 'MOD_VIAJES', canRead: true, canUpdate: true }] },
  } as never)
  mockGet.mockImplementation((url: string) =>
    url.endsWith('/hojas-ruta/h1') ? Promise.resolve(h)
      : url.includes('hojas-ruta?') ? Promise.resolve([{ id: 'h1' }])
      : url.endsWith('/medios-cobro') ? Promise.resolve([{ id: 'm-ef', nombre: 'Efectivo', tipo: 'Efectivo' }])
      : Promise.reject(new Error(`sin respuesta: ${url}`)),
  )
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(<QueryClientProvider client={qc}><ConsolaChoferScreen /></QueryClientProvider>)
}

beforeEach(() => {
  jest.clearAllMocks()
  storage.clearAll()
  useLogisticaStore.getState().reset()
  act(() => onlineManager.setOnline(true))
  conTema('light')
})
afterEach(() => { act(() => onlineManager.setOnline(true)) })

/** What "¡Llegué!" leaves in the queue is checked in llegadas.test. */
const postergaciones = () => leerCola('u1').filter((a) => a.tipo === 'posponer')
const pospuestas = () => useParadasPospuestas.getState().porHoja.h1?.pospuestas ?? {}

describe('"Volver más tarde" reaches the office', () => {
  it.each([true, false])('a delivery stop (signal: %s): one action with its key and the same time the phone shows; the stop stays pending', async (conSenal) => {
    pintar()
    await screen.findByLabelText('¡Llegué!')
    if (!conSenal) act(() => onlineManager.setOnline(false))
    await userEvent.press(screen.getByLabelText('¡Llegué!'))
    await userEvent.press(await screen.findByText('Volver más tarde'))
    const cola = postergaciones()
    expect(cola).toEqual([expect.objectContaining({
      tipo: 'posponer', deCobro: false, hojaDeRutaId: 'h1', paradaId: 'p1', clienteNombre: 'Cliente p1',
      cuerpo: { claveIdempotencia: cola[0].clave, pasoEn: new Date(pospuestas().p1).toISOString() },
    })])
    expect(await screen.findByText('Para volver más tarde (1)')).toBeTruthy()
    expect(screen.getByText('0 de 2 entregadas')).toBeTruthy()
    expect(screen.queryByText(/Guardado sin señal/)).toBeNull()
    // With signal it goes out by itself: nothing is announced as waiting for signal. Without it, the arrival waits too.
    expect(screen.queryAllByLabelText('2 acciones esperando señal')).toHaveLength(conSenal ? 0 : 1)
  })

  it('a collection stop: the action is marked as a collection', async () => {
    pintar(hoja({ detalles: [entrega('p1', 1, 'Calle A 1', 2), entrega('p3', 3, 'Calle C 3')] }))
    await userEvent.press(await screen.findByLabelText('Cobrar en Av. Cobro 2'))
    await userEvent.press(await screen.findByText('Volver más tarde'))
    const cola = postergaciones()
    expect(cola).toEqual([expect.objectContaining({
      tipo: 'posponer', deCobro: true, hojaDeRutaId: 'h1', paradaId: 'pc1', clienteNombre: 'Don Pepe',
      cuerpo: { claveIdempotencia: cola[0].clave, pasoEn: new Date(pospuestas().pc1).toISOString() },
    })])
    expect(await screen.findByText('Para volver más tarde (1)')).toBeTruthy()
  })

  it('a double tap is one visit: one action', async () => {
    pintar()
    await userEvent.press(await screen.findByLabelText('¡Llegué!'))
    const boton = await screen.findByText('Volver más tarde')
    act(() => {
      fireEvent.press(boton)
      fireEvent.press(boton)
    })
    expect(postergaciones()).toHaveLength(1)
  })

  const posponerLaPrimera = async () => {
    await userEvent.press(await screen.findByLabelText('¡Llegué!'))
    await userEvent.press(await screen.findByText('Volver más tarde'))
  }
  const AVISO = /Quedó para más tarde|Es la última parada/

  it('the notice belongs to its trip: the next trip opens without it', async () => {
    pintar()
    await posponerLaPrimera()
    expect(await screen.findByText('Quedó para más tarde. La próxima es la parada 2: Av. Cobro 2.')).toBeTruthy()
    const otra = hoja({ id: 'h2', detalles: [entrega('q1', 1, 'Calle Q 1'), entrega('q2', 2, 'Calle Q 2')], paradasCobro: [] })
    mockGet.mockImplementation(() => Promise.resolve(otra))
    act(() => useLogisticaStore.getState().setActiveTripId('h2'))
    expect(await screen.findByText('0 de 2 entregadas')).toBeTruthy()
    expect(await screen.findByText('Calle Q 1')).toBeTruthy()
    expect(screen.queryByText(AVISO)).toBeNull()
  })

  it('the notice leaves when the trip is closed', async () => {
    pintar()
    await posponerLaPrimera()
    await screen.findByText(AVISO)
    const cerrada = hoja({ estado: 3 })
    mockGet.mockImplementation(() => Promise.resolve(cerrada))
    act(() => useHojaRutaGuardada.getState().guardar(cerrada as never))
    expect(await screen.findByText('Viaje finalizado.')).toBeTruthy()
    expect(screen.queryByText(AVISO)).toBeNull()
  })

  it('"Ir ahora" stays on the phone: it adds nothing to the queue', async () => {
    pintar()
    await userEvent.press(await screen.findByLabelText('¡Llegué!'))
    await userEvent.press(await screen.findByText('Volver más tarde'))
    await userEvent.press(await screen.findByLabelText('Ir ahora a la parada 1: Calle A 1'))
    expect(postergaciones()).toHaveLength(1)
    expect(mockPost).not.toHaveBeenCalled()
  })

  const entregarLaPrimera = async () => {
    mockPost.mockResolvedValue({ paradaId: 'p1', repetida: false })
    await userEvent.press(await screen.findByLabelText('¡Llegué!'))
    await userEvent.press(await screen.findByLabelText('Entregué todo'))
    await userEvent.press(screen.getByLabelText('No'))
    await userEvent.press(screen.getByLabelText('Efectivo'))
    await userEvent.type(screen.getByLabelText('Monto del cobro 1'), '1000')
    await userEvent.press(screen.getByLabelText('Continuar'))
    await noSumarOtroCobro()
    await confirmarEntrega()
    await screen.findByLabelText('Entrega lista')
  }

  it.each([
    ['in the shared order', hoja(), 'Sigue · Parada 2 · Solo cobro'],
    ['after every delivery', hoja({ detalles: [entrega('p1', 1, 'Calle A 1')] }), 'Sigue · Solo cobro'],
  ])('a delivery followed by a collection (%s) is not the last stop: it announces the collection and keeps the trip open', async (_caso, h, titulo) => {
    pintar(h)
    await entregarLaPrimera()
    expect(screen.getByText(titulo)).toBeTruthy()
    expect(screen.queryByText('Era la última parada. Cerrá el viaje cuando llegues al depósito, así queda guardada la vuelta.')).toBeNull()
    await userEvent.press(screen.getByLabelText('Siguiente parada'))
    expect(screen.queryByLabelText('Entrega lista')).toBeNull()
    expect(screen.queryByText('¿Cerrar el viaje?')).toBeNull()
    expect(screen.getAllByText(/Av. Cobro 2/).length).toBeGreaterThan(0)
  })

  it('with no stop left it says it was the last one', async () => {
    pintar(hoja({ detalles: [entrega('p1', 1, 'Calle A 1')], paradasCobro: [{ ...COBRO, estado: 2 }] }))
    await entregarLaPrimera()
    expect(screen.getByText('Era la última parada. Cerrá el viaje cuando llegues al depósito, así queda guardada la vuelta.')).toBeTruthy()
    expect(screen.getByLabelText('Terminé el viaje')).toBeTruthy()
  })

  const enEspera = () => encolarPosponer('u1', { hojaDeRutaId: 'h1', paradaId: 'p1', clienteNombre: 'Cliente p1', deCobro: false })

  it('a postponement still waiting goes out before the later arrival and delivery of that stop', async () => {
    mockPost.mockResolvedValue({ paradaId: 'p1', repetida: false })
    enEspera()
    pintar()
    await userEvent.press(await screen.findByLabelText('¡Llegué!'))
    await userEvent.press(await screen.findByLabelText('Entregué todo'))
    await userEvent.press(screen.getByLabelText('No'))
    await userEvent.press(screen.getByLabelText('Efectivo'))
    await userEvent.type(screen.getByLabelText('Monto del cobro 1'), '1000')
    await userEvent.press(screen.getByLabelText('Continuar'))
    await noSumarOtroCobro()
    await userEvent.type(screen.getByLabelText('Quién recibió'), 'Abel')
    await confirmarEntrega()
    await screen.findByLabelText('Entrega lista')
    const deLaHoja = mockPost.mock.calls.map(([u]) => (u as string).replace('/api/v1/Logistica/hojas-ruta/h1', ''))
    expect(deLaHoja).toEqual(['/paradas/p1/posponer', '/llegadas', '/paradas/p1/entregar'])
    expect(leerCola('u1')).toEqual([])
  })

  it('a postponement still waiting does not block closing the trip', async () => {
    enEspera()
    pintar(hoja({ detalles: [entrega('p1', 1, 'Calle A 1', 2)], paradasCobro: [] }))
    await userEvent.press(await screen.findByLabelText('Cerrar viaje'))
    expect(await screen.findByText('¿Cerrar el viaje?')).toBeTruthy()
    expect(screen.queryByText(/Falta mandar/)).toBeNull()
  })
})
