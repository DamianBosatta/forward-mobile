import React from 'react'
import { Linking, StyleSheet } from 'react-native'
import { onlineManager, QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, render, screen, userEvent, waitFor, within } from '@testing-library/react-native'
import { ApiError } from '@/core/api/client'
import { formatToLocalTime } from '@/core/utils/fecha'
import { useAuthStore } from '@/core/auth/store/auth.store'
import { useHojaRutaGuardada } from '@/features/logistica/store/hojaRutaGuardada.store'
import { useParadasPospuestas } from '@/features/logistica/store/paradasPospuestas.store'
import { useLogisticaStore } from '@/features/logistica/store/logistica.store'
import { leerCola, quitarDeCola } from '@/features/logistica/cola/colaConsola'
import { useParadaPedida } from '@/features/logistica/llegada/paradaPedida.store'
import { conTema, TEMAS } from '@/core/ui/fw/__testing__/tema'
import { reiniciarCamara } from '@/features/logistica/__testing__/camara'
import { themeColors } from '@/libs/theme'
import { deshacerLlegada, marcarLlegada } from '../llegadaDeParada'
import ConsolaChoferScreen from '@/app/(tabs)/logistica/consola'

/** "¡Llegué!" stores the time and the delivery shows "Llegaste HH:MM" with "Deshacer" (S4, S5). */
const mockAncho = jest.fn(() => 390)
jest.mock('@/libs/useResponsive', () => ({
  useResponsive: () => {
    const w = mockAncho()
    return { width: w, height: 800, isTablet: w >= 600, isLarge: w >= 600, isTabletLandscape: w >= 900, scale: (n: number) => n }
  },
}))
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
  useNavigation: () => ({ dispatch: jest.fn() }),
  DrawerActions: { openDrawer: jest.fn() },
  useFocusEffect: (cb: () => void) => { require('react').useEffect(cb, [cb]) },
}))
jest.mock('@/features/logistica/components/PedidoDetalleModal', () => ({ PedidoDetalleModal: () => null }))
jest.mock('@/features/pedidos/lib/sharePdf', () => ({ sharePdf: jest.fn() }))
jest.mock('expo-camera', () => require('@/features/logistica/__testing__/camara').expoCameraSimulada)

const LLEGO = '2026-12-24T13:42:00Z'
const parada = (id: string, orden: number, o: Record<string, unknown> = {}) => ({
  id, orden, ventaId: 'v', clienteId: `c-${id}`, telefono: '', cantidadBultos: 1, latitud: 0, longitud: 0, estado: 1, montoTotal: 1000,
  clienteNombre: `Cliente ${id}`, direccion: `Calle ${id}`, ...o,
})
const hoja = (o: Record<string, unknown> = {}) => ({
  id: 'h1', choferId: 'u1', choferNombre: 'Carlos', vehiculoId: 'x', vehiculoPatente: 'AB 123 CD',
  estado: 2, fechaSalida: '2026-10-07T11:00:00Z', rutaCalculada: true, distanciaTotalMetros: 0, exigeFotoRemitoAlEntregar: false,
  detalles: [parada('p1', 1), parada('p2', 2)], ...o,
})
const COBRO = { id: 'c1', orden: 2, clienteId: 'x', clienteNombre: 'Nora', direccion: 'Luro 1', estado: 1, saldoEsperado: 100 }

function pintar(h: Record<string, unknown> = hoja()) {
  mockGet.mockImplementation((url: string) =>
    url.endsWith('/hojas-ruta/h1') ? Promise.resolve(h)
      : url.includes('hojas-ruta?') ? Promise.resolve([{ id: 'h1' }])
      : url.endsWith('/medios-cobro') ? Promise.resolve([{ id: 'm-ef', nombre: 'Efectivo', tipo: 'Efectivo' }])
      : Promise.reject(new Error(`sin respuesta: ${url}`)),
  )
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(<QueryClientProvider client={qc}><ConsolaChoferScreen /></QueryClientProvider>)
}
/** El botón del panel de abajo: la tarjeta del cobro tiene su propio «Cobrar». */
const botonFijo = (name: string) => within(screen.getByTestId('consola-panel')).getByRole('button', { name })
const cola = () => leerCola('u1').map((a) => [a.tipo, (a as { cuerpo?: { paradaIds?: string[] } }).cuerpo?.paradaIds])

beforeEach(() => {
  conTema('light')
  mockAncho.mockReturnValue(390)
  reiniciarCamara()
  // Without signal: what the tap leaves in the phone is what is checked.
  onlineManager.setOnline(false)
  useAuthStore.setState({
    user: { id: 'u1', username: 'c', nombre: 'Carlos', apellido: 'C', roles: [], permissions: [{ module: 'MOD_VIAJES', canRead: true, canUpdate: true }] },
  } as never)
  useLogisticaStore.getState().clearActiveTrip()
  useHojaRutaGuardada.getState().borrar()
  useParadasPospuestas.getState().olvidarTodo()
  useParadaPedida.getState().olvidar()
  for (const a of leerCola('u1')) quitarDeCola('u1', a.clave)
  mockPost.mockReset().mockResolvedValue([])
  jest.spyOn(Linking, 'openURL').mockClear().mockResolvedValue(undefined as never)
})
afterEach(() => onlineManager.setOnline(true))
/** The trip query is paused offline: the first load has signal. */
const abrirViaje = async (h?: Record<string, unknown>, listo = () => screen.findByLabelText('Próxima parada')) => {
  onlineManager.setOnline(true)
  const vista = pintar(h)
  await listo()
  act(() => onlineManager.setOnline(false))
  return vista
}

describe.each(TEMAS)('the delivery says when the driver arrived (%s)', (tema) => {
  it.each([390, 800])('at %i wide: "Llegaste HH:MM" in Argentine time, with a "Deshacer" big enough to touch', async (ancho) => {
    conTema(tema)
    mockAncho.mockReturnValue(ancho)
    await abrirViaje(hoja({ detalles: [parada('p1', 1, { llegadaMarcadaEn: LLEGO }), parada('p2', 2)] }))
    // Ya llegó: el botón fijo dice lo que sigue.
    expect(screen.queryByLabelText('¡Llegué!')).toBeNull()
    await userEvent.press(screen.getByRole('button', { name: 'Entregar' }))
    expect(screen.getByText('Llegaste 10:42')).toBeTruthy()
    expect(StyleSheet.flatten(screen.getByTestId('llegaste').props.style).backgroundColor).toBe(themeColors[tema].chip.entregado.bg)
    expect(StyleSheet.flatten(screen.getByLabelText('Deshacer la llegada').props.style).minHeight).toBeGreaterThanOrEqual(44)
    // The first time stays: nothing new goes to the server.
    expect(cola()).toEqual([])
  })
})

describe('"¡Llegué!" on the trip', () => {
  it('without signal it stores the arrival of every order of the visit, shows it, and "Deshacer" takes it back', async () => {
    const mismo = { clienteId: 'c', clienteNombre: 'Abel', direccion: 'Calle 1' }
    await abrirViaje(hoja({ detalles: [parada('p1', 1, mismo), parada('p2', 2, mismo), parada('p3', 3)] }))
    const antes = Date.now()
    await userEvent.press(screen.getByLabelText('¡Llegué!'))
    expect(cola()).toEqual([['llegada', ['p1', 'p2']]])
    expect(['0', '1'].map((m) => `Llegaste ${formatToLocalTime(new Date(antes + Number(m) * 60_000).toISOString(), 'HH:mm')}`)).toContain(screen.getByText(/^Llegaste/).props.children)
    await userEvent.press(screen.getByLabelText('Deshacer la llegada'))
    expect(screen.queryByText(/^Llegaste/)).toBeNull()
    expect(cola().at(-1)).toEqual(['deshacerLlegada', ['p1', 'p2']])
  })

  it('with the arrival still queued the button says "Entregar", never queues it twice, and "Deshacer" brings "¡Llegué!" back', async () => {
    await abrirViaje()
    await userEvent.press(screen.getByLabelText('¡Llegué!'))
    await userEvent.press(screen.getByLabelText('Volver'))
    expect(screen.queryByLabelText('¡Llegué!')).toBeNull()
    await userEvent.press(screen.getByRole('button', { name: 'Entregar' }))
    expect(cola()).toEqual([['llegada', ['p1']]])
    await userEvent.press(screen.getByLabelText('Deshacer la llegada'))
    await userEvent.press(screen.getByLabelText('Volver'))
    expect(screen.getByRole('button', { name: '¡Llegué!' })).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Entregar' })).toBeNull()
  })

  it('a waiting arrival does not stop the driver from closing the trip nor counts as an unsent delivery', async () => {
    await abrirViaje()
    act(() => marcarLlegada('u1', useHojaRutaGuardada.getState().hoja!, 'p1'))
    expect(screen.queryByText(/Falta mandar/)).toBeNull()
  })

  it('an order of the visit left for later keeps waiting for its own arrival', () => {
    const mismo = { clienteId: 'c', clienteNombre: 'Abel', direccion: 'Calle 1' }
    const h = hoja({ detalles: [parada('p1', 1, mismo), parada('p2', 2, mismo)] }) as never
    useParadasPospuestas.getState().posponer('h1', 'p2', 1)
    marcarLlegada('u1', h, 'p1')
    marcarLlegada('u1', h, 'p1')
    expect(cola()).toEqual([['llegada', ['p1']]])
    marcarLlegada('u1', h, 'p2')
    expect(cola().at(-1)).toEqual(['llegada', ['p2']])
  })

  it('"Deshacer" leaves alone the orders of the visit marked at another time', () => {
    const mismo = { clienteId: 'c', clienteNombre: 'Abel', direccion: 'Calle 1' }
    const h = hoja({ detalles: [parada('p1', 1, { ...mismo, llegadaMarcadaEn: LLEGO }), parada('p2', 2, { ...mismo, llegadaMarcadaEn: '2026-12-24T10:00:00Z' })] }) as never
    deshacerLlegada('u1', h, 'p1')
    expect(cola()).toEqual([['deshacerLlegada', ['p1']]])
  })
})

describe.each(TEMAS)('"¡Llegué!" at a collection or a supplier that comes next (%s)', (tema) => {
  const HECHA = [parada('p1', 1, { estado: 2 })]
  const PROVEEDOR = { id: 's1', orden: 2, estado: 1, proveedorNombre: 'Molino', direccion: 'Luro 9', tarea: 1 }
  const conCobro = (o: Record<string, unknown> = {}) => hoja({ detalles: HECHA, paradasCobro: [COBRO], ...o })
  const conProveedor = (o: Record<string, unknown> = {}) => hoja({ detalles: HECHA, paradasProveedor: [PROVEEDOR], ...o })
  beforeEach(() => conTema(tema))

  it('a collection stores the time of the tap and opens its screen, with "Deshacer"', async () => {
    await abrirViaje(conCobro(), () => screen.findByLabelText('Cobrar en Luro 1'))
    await userEvent.press(screen.getByLabelText('Cómo llegar'))
    expect(jest.mocked(Linking.openURL).mock.calls.at(-1)?.[0]).toContain('Luro')
    const antes = Date.now()
    await userEvent.press(screen.getByLabelText('¡Llegué!'))
    expect(cola()).toEqual([['llegada', ['c1']]])
    expect(['0', '1'].map((m) => `Llegaste ${formatToLocalTime(new Date(antes + Number(m) * 60_000).toISOString(), 'HH:mm')}`)).toContain(screen.getByText(/^Llegaste/).props.children)
    await userEvent.press(screen.getByLabelText('Deshacer la llegada'))
    expect(cola().at(-1)).toEqual(['deshacerLlegada', ['c1']])
  })

  it('a collection between deliveries (shared order) has it too, and "Ir" goes to that collection', async () => {
    await abrirViaje(hoja({ detalles: [parada('p1', 1, { estado: 2 }), parada('p2', 3)], paradasCobro: [COBRO] }), () => screen.findByLabelText('Cobrar en Luro 1'))
    await userEvent.press(screen.getByLabelText('Cómo llegar'))
    expect(jest.mocked(Linking.openURL).mock.calls.at(-1)?.[0]).toContain('Luro')
    await userEvent.press(screen.getByLabelText('¡Llegué!'))
    expect(cola()).toEqual([['llegada', ['c1']]])
    expect(screen.getByText(/^Llegaste/)).toBeTruthy()
  })

  it('with the collections at the end, the button is of the delivery until the deliveries are done', async () => {
    await abrirViaje(conCobro({ detalles: [parada('p1', 1)] }))
    await userEvent.press(screen.getByLabelText('¡Llegué!'))
    expect(cola()).toEqual([['llegada', ['p1']]])
  })

  it('a collection already marked keeps its first time: the button only opens it, as in a delivery', async () => {
    await abrirViaje(conCobro({ paradasCobro: [{ ...COBRO, llegadaMarcadaEn: LLEGO }] }), () => screen.findByLabelText('Cobrar en Luro 1'))
    expect(screen.queryByLabelText('¡Llegué!')).toBeNull()
    await userEvent.press(botonFijo('Cobrar'))
    expect(screen.getByText('Llegaste 10:42')).toBeTruthy()
    expect(cola()).toEqual([])
  })

  it('a collection with its arrival still queued says "Cobrar", and "Deshacer" brings "¡Llegué!" back', async () => {
    await abrirViaje(conCobro(), () => screen.findByLabelText('Cobrar en Luro 1'))
    act(() => marcarLlegada('u1', useHojaRutaGuardada.getState().hoja!, 'c1'))
    expect(screen.queryByLabelText('¡Llegué!')).toBeNull()
    expect(botonFijo('Cobrar')).toBeTruthy()
    act(() => deshacerLlegada('u1', useHojaRutaGuardada.getState().hoja!, 'c1'))
    expect(screen.getByRole('button', { name: '¡Llegué!' })).toBeTruthy()
  })

  it('a supplier shows the time on its card; the button leaves and comes back with "Deshacer"', async () => {
    await abrirViaje(conProveedor(), () => screen.findByText('Luro 9'))
    await userEvent.press(screen.getByLabelText('¡Llegué!'))
    expect(cola()).toEqual([['llegada', ['s1']]])
    expect(screen.getByText(/^Llegaste/)).toBeTruthy()
    expect(screen.queryByLabelText('¡Llegué!')).toBeNull()
    await userEvent.press(screen.getByLabelText('Deshacer la llegada'))
    expect(screen.getByLabelText('¡Llegué!')).toBeTruthy()
  })

  it.each([['someone else drives the trip', { choferId: 'u2' }], ['the trip has not started', { estado: 1 }]])('no button when %s', async (_caso, o) => {
    const vista = await abrirViaje(conCobro(o), () => screen.findByText('Nora'))
    expect(screen.queryByLabelText('¡Llegué!')).toBeNull()
    vista.unmount()
    useHojaRutaGuardada.getState().borrar()
    await abrirViaje(conProveedor(o), () => screen.findByText('Luro 9'))
    expect(screen.queryByLabelText('¡Llegué!')).toBeNull()
  })
})

describe('an arrival the server cannot take', () => {
  it('does not hold the report of its stop: it goes straight and the arrival keeps waiting', async () => {
    await abrirViaje()
    await userEvent.press(screen.getByLabelText('¡Llegué!'))
    await userEvent.press(await screen.findByLabelText('No pude entregar'))
    await userEvent.press(screen.getByLabelText('Cerrado o sin nadie'))
    act(() => onlineManager.setOnline(true))
    mockPost.mockImplementation((u: string) => (u.endsWith('/llegadas') ? Promise.reject(new ApiError(503, 'No disponible')) : Promise.resolve({})))
    await userEvent.press(screen.getByLabelText('Avisar a Ventas'))
    const HOJA = '/api/v1/Logistica/hojas-ruta/h1'
    await waitFor(() => expect(mockPost.mock.calls.map(([u]) => u)).toEqual([`${HOJA}/llegadas`, `${HOJA}/reportar-parada`]))
    expect(leerCola('u1').map((a) => a.tipo)).toEqual(['llegada'])
  })
})

describe('the stop the arrival notice asked for', () => {
  it('opens the delivery once', async () => {
    await abrirViaje(hoja({ detalles: [parada('p1', 1, { llegadaMarcadaEn: LLEGO }), parada('p2', 2)] }))
    act(() => useParadaPedida.getState().pedir({ hojaId: 'h1', paradaId: 'p1' }))
    expect(await screen.findByText('Llegaste 10:42')).toBeTruthy()
    expect(screen.getByLabelText('Entregué todo')).toBeTruthy()
    expect(useParadaPedida.getState().pedida).toBeNull()
  })

  it('opens it also when the notice started the app', async () => {
    useParadaPedida.getState().pedir({ hojaId: 'h1', paradaId: 'p1' })
    onlineManager.setOnline(true)
    pintar()
    expect(await screen.findByLabelText('Entregué todo')).toBeTruthy()
  })

  it('opens a collection, with its arrival and its "Deshacer"', async () => {
    await abrirViaje(hoja({ detalles: [parada('p1', 1, { estado: 2 })], paradasCobro: [{ ...COBRO, llegadaMarcadaEn: LLEGO }] }), () => screen.findByLabelText('Cobrar en Luro 1'))
    act(() => useParadaPedida.getState().pedir({ hojaId: 'h1', paradaId: 'c1' }))
    expect(await screen.findByText('Llegaste 10:42')).toBeTruthy()
    await userEvent.press(screen.getByLabelText('Deshacer la llegada'))
    expect(cola()).toEqual([['deshacerLlegada', ['c1']]])
    expect(screen.queryByText('Llegaste 10:42')).toBeNull()
  })

  it('a supplier shows it on its card', async () => {
    await abrirViaje(hoja({ detalles: [parada('p1', 1, { estado: 2 })], paradasProveedor: [{ id: 's1', orden: 2, estado: 1, proveedorNombre: 'Molino', direccion: 'Luro 9', tarea: 1, llegadaMarcadaEn: LLEGO }] }), () => screen.findByText('Llegaste 10:42'))
    expect(screen.getByText('Llegaste 10:42')).toBeTruthy()
    await userEvent.press(screen.getByLabelText('Deshacer la llegada'))
    expect(cola()).toEqual([['deshacerLlegada', ['s1']]])
  })
})
