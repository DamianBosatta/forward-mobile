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
import { encolarAccion, leerCola, quitarDeCola } from '@/features/logistica/cola/colaConsola'
import { useParadaPedida } from '@/features/logistica/llegada/paradaPedida.store'
import { conTema, TEMAS } from '@/core/ui/fw/__testing__/tema'
import { reiniciarCamara } from '@/features/logistica/__testing__/camara'
import { themeColors } from '@/libs/theme'
import { deshacerLlegada, marcarLlegada } from '../llegadaDeParada'
import { conSubidaDeFotos, confirmarEntrega, fotoDelRemito } from '@/features/logistica/__testing__/confirmar'
import ConsolaChoferScreen from '@/app/(tabs)/logistica/consola'

/** El botón fijo de la parada (S9) y la cuenta única de paradas (S10) en la pantalla real del viaje. */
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

const HECHO = 2, FALLIDO = 3
const cobro = (id: string, orden: number, o: Record<string, unknown> = {}) => ({ ...COBRO, id, orden, clienteNombre: `Nora ${id}`, direccion: `Luro ${id}`, ...o })
const prov = (id: string, orden: number, o: Record<string, unknown> = {}) => ({ id, orden, estado: 1, proveedorNombre: `Molino ${id}`, direccion: `Ruta ${id}`, tarea: 1, ...o })
const panel = () => screen.queryByTestId('consola-panel')
const progreso = () => screen.findByTestId('consola-progreso')
/** What the header and the bar say, plus "Parada N de M" of the panel when it is there. */
const avance = () => {
  const cab = within(screen.getByTestId('consola-progreso'))
  const barra = cab.getByLabelText('Paradas hechas').props.accessibilityValue
  const lugar = panel() ? within(panel()!).queryByText(/^Parada \d+ de \d+$/) : null
  const crudo = lugar ? ([] as unknown[]).concat(lugar.props.children).join('') : null
  return {
    texto: ([] as unknown[]).concat(cab.getByText(/ de \d+ parada/).props.children).join(''),
    porciento: ([] as unknown[]).concat(cab.getByText(/%$/).props.children).join(''),
    barra: [barra.now, barra.max],
    lugar: crudo,
  }
}

describe('S10 · una sola cuenta', () => {
  it.each([
    ['entregas y cobros al final', { detalles: [parada('p1', 1), parada('p2', 2), parada('p3', 3)], paradasCobro: [cobro('c1', 4), cobro('c2', 5)] },
      { texto: '0 de 5 paradas', porciento: '0 %', barra: [0, 5], lugar: 'Parada 1 de 5' }],
    ['cobros al final, uno ya cobrado y una entrega fallida', { detalles: [parada('p1', 1, { estado: FALLIDO }), parada('p2', 2)], paradasCobro: [cobro('c1', 3, { estado: HECHO }), cobro('c2', 4)] },
      { texto: '2 de 4 paradas', porciento: '50 %', barra: [2, 4], lugar: 'Parada 2 de 4' }],
    ['orden compartido con los tres tipos; todo lo hecho salió mal', { detalles: [parada('p1', 1, { estado: FALLIDO }), parada('p2', 4), parada('p3', 5)], paradasCobro: [cobro('c1', 2, { estado: FALLIDO })], paradasProveedor: [prov('s1', 3, { estado: FALLIDO })] },
      { texto: '3 de 5 paradas', porciento: '60 %', barra: [3, 5], lugar: 'Parada 4 de 5' }],
    ['proveedor y cobro al final, sin mezclar', { detalles: [parada('p1', 1), parada('p2', 2)], paradasCobro: [cobro('c1', 3)], paradasProveedor: [prov('s1', 4, { estado: HECHO })] },
      { texto: '1 de 4 paradas', porciento: '25 %', barra: [1, 4], lugar: 'Parada 1 de 4' }],
    ['una sola parada', { detalles: [parada('p1', 1)] },
      { texto: '0 de 1 parada', porciento: '0 %', barra: [0, 1], lugar: 'Parada 1 de 1' }],
    ['todo hecho', { detalles: [parada('p1', 1, { estado: HECHO }), parada('p2', 3, { estado: FALLIDO })], paradasCobro: [cobro('c1', 2, { estado: HECHO })], paradasProveedor: [prov('s1', 4, { estado: FALLIDO })] },
      { texto: '4 de 4 paradas', porciento: '100 %', barra: [4, 4], lugar: null }],
    ['cero paradas', { detalles: [] },
      { texto: '0 de 0 paradas', porciento: '0 %', barra: [0, 0], lugar: null }],
    ['solo proveedores', { detalles: [], paradasProveedor: [prov('s1', 1, { estado: HECHO }), prov('s2', 2)] },
      { texto: '1 de 2 paradas', porciento: '50 %', barra: [1, 2], lugar: null }],
    ['solo cobros, todos resueltos', { detalles: [], paradasCobro: [cobro('c1', 1, { estado: HECHO }), cobro('c2', 2, { estado: FALLIDO })] },
      { texto: '2 de 2 paradas', porciento: '100 %', barra: [2, 2], lugar: null }],
    ['dos pedidos del mismo cliente son dos paradas en los tres lugares', { detalles: [parada('p1', 1, { clienteNombre: 'Kiosco', direccion: 'Calle 1' }), parada('p2', 2, { clienteNombre: 'Kiosco', direccion: 'Calle 1' }), parada('p3', 3)] },
      { texto: '0 de 3 paradas', porciento: '0 %', barra: [0, 3], lugar: 'Parada 1 de 3' }],
  ])('%s', async (_n, o, espera) => {
    await abrirViaje(hoja(o), progreso)
    expect(avance()).toEqual(espera)
  })

  it('una entrega fallida que todavía espera señal también suma', async () => {
    await abrirViaje(hoja({ paradasCobro: [cobro('c1', 3)] }))
    expect(avance()).toMatchObject({ texto: '0 de 3 paradas', lugar: 'Parada 1 de 3' })
    act(() => { encolarAccion('u1', { tipo: 'noEntrega', clave: 'r1', hojaDeRutaId: 'h1', paradaId: 'p1', clienteNombre: 'A', cuerpo: { claveIdempotencia: 'r1', entregado: false, motivoRechazo: 'Cerrado' } } as never) })
    await waitFor(() => expect(avance()).toMatchObject({ texto: '1 de 3 paradas', barra: [1, 3], lugar: 'Parada 2 de 3' }))
  })

  it.each([
    ['cobros al final', { detalles: [parada('p1', 1, { estado: HECHO }), parada('p2', 2, { estado: HECHO })], paradasCobro: [cobro('c1', 3, { llegadaMarcadaEn: LLEGO }), cobro('c2', 4)] }, 'Parada 3 de 4 · Solo cobro'],
    ['orden compartido con proveedor', { detalles: [parada('p1', 1, { estado: HECHO }), parada('p2', 3)], paradasCobro: [cobro('c1', 2, { llegadaMarcadaEn: LLEGO })], paradasProveedor: [prov('s1', 4)] }, 'Parada 2 de 4 · Solo cobro'],
  ])('la pantalla del cobro dice el mismo total: %s', async (_n, o, subtitulo) => {
    await abrirViaje(hoja(o), progreso)
    await userEvent.press(botonFijo('Cobrar'))
    expect(screen.getByText(subtitulo)).toBeTruthy()
  })

  /** The notice under the header: its condition changed from `totalParadas > 0` to `mixto`; it must say what it said before. */
  it.each([
    ['solo cobros pendientes', { detalles: [], paradasCobro: [cobro('c1', 1), cobro('c2', 2)] }, []],
    ['solo cobros, todos resueltos', { detalles: [], paradasCobro: [cobro('c1', 1, { estado: HECHO }), cobro('c2', 2, { estado: HECHO })] }, []],
    ['entregas hechas y cobros al final', { detalles: [parada('p1', 1, { estado: HECHO })], paradasCobro: [cobro('c1', 2)] }, ['Entregas completas.']],
    ['entregas y cobros hechos', { detalles: [parada('p1', 1, { estado: HECHO })], paradasCobro: [cobro('c1', 2, { estado: HECHO })] }, ['Ruta completa.']],
    ['solo proveedores, todos resueltos', { detalles: [], paradasProveedor: [prov('s1', 1, { estado: HECHO })] }, ['Ruta completa.']],
    ['sin paradas', { detalles: [] }, ['Esta hoja de ruta no tiene paradas.']],
  ])('el aviso de la ruta no cambia: %s', async (_n, o, espera) => {
    await abrirViaje(hoja(o), progreso)
    const vistos = ['Entregas completas.', 'Ruta completa.', 'Esta hoja de ruta no tiene paradas.'].filter((t) => screen.queryByText(t))
    expect(vistos).toEqual(espera)
  })

  it('"Entrega lista" muestra el mismo avance que el encabezado, con cobros al final', async () => {
    let h: Record<string, unknown> = hoja({ paradasCobro: [cobro('c1', 3)] })
    pintar(h)
    mockGet.mockImplementation((url: string) =>
      url.endsWith('/hojas-ruta/h1') ? Promise.resolve(h)
        : url.includes('hojas-ruta?') ? Promise.resolve([{ id: 'h1' }])
        : url.endsWith('/medios-cobro') ? Promise.resolve([{ id: 'm-ef', nombre: 'Efectivo', tipo: 'Efectivo' }])
        : url.endsWith('/lineas') ? Promise.resolve([])
        : Promise.reject(new Error(`sin respuesta: ${url}`)))
    act(() => onlineManager.setOnline(true))
    mockPost.mockImplementation(async (url: string) => {
      if (url.endsWith('/entregar')) h = hoja({ detalles: [parada('p1', 1, { estado: HECHO }), parada('p2', 2)], paradasCobro: [cobro('c1', 3)] })
      return { paradaId: 'p1', repetida: false }
    })
    conSubidaDeFotos(mockPost)
    await userEvent.press(await screen.findByLabelText('¡Llegué!'))
    await userEvent.press(await screen.findByLabelText('Entregué todo'))
    await userEvent.press(screen.getByLabelText('No'))
    await userEvent.press(screen.getByLabelText('Continuar'))
    await fotoDelRemito()
    await userEvent.type(screen.getByLabelText('Quién recibió'), 'Abel')
    await confirmarEntrega()
    await screen.findByLabelText('Entrega lista')
    await waitFor(() => expect(screen.getAllByText('1 de 3 paradas').length).toBeGreaterThan(0))
    const listas = screen.getAllByLabelText('Paradas hechas').map((b) => [b.props.accessibilityValue.now, b.props.accessibilityValue.max])
    expect(new Set(listas.map(String))).toEqual(new Set(['1,3']))
    expect(screen.queryByText(/entregadas/i)).toBeNull()
    await userEvent.press(screen.getByLabelText('Siguiente entrega'))
    await waitFor(() => expect(avance()).toMatchObject({ texto: '1 de 3 paradas', barra: [1, 3], lugar: 'Parada 2 de 3' }))
  })

  it('nada en la pantalla sigue hablando de "entregadas"', async () => {
    await abrirViaje(hoja({ paradasCobro: [cobro('c1', 3)] }))
    expect(screen.queryByText(/entregadas/i)).toBeNull()
  })
})

const fijo = () => (panel() ? within(panel()!).queryAllByRole('button').map((b) => b.props.accessibilityLabel).filter((l: string) => l !== 'Cómo llegar') : [])
const M = { llegadaMarcadaEn: LLEGO }

describe('S9 · el botón fijo', () => {
  it.each([
    ['entrega sin llegada', {}, ['¡Llegué!']],
    ['entrega con llegada', { detalles: [parada('p1', 1, M), parada('p2', 2)] }, ['Entregar']],
    ['la llegada marcada es de otra parada, ya resuelta', { detalles: [parada('p1', 1, { ...M, estado: HECHO }), parada('p2', 2)] }, ['¡Llegué!']],
    ['la llegada marcada es de otra que viene después', { detalles: [parada('p1', 1), parada('p2', 2, M)] }, ['¡Llegué!']],
    ['el cobro del final está marcado pero falta una entrega', { detalles: [parada('p1', 1)], paradasCobro: [cobro('c1', 2, M)] }, ['¡Llegué!']],
    ['cobro en el medio sin llegada', { detalles: [parada('p1', 1, { estado: HECHO }), parada('p2', 3, M)], paradasCobro: [cobro('c1', 2)] }, ['¡Llegué!']],
    ['cobro en el medio con llegada', { detalles: [parada('p1', 1, { estado: HECHO }), parada('p2', 3)], paradasCobro: [cobro('c1', 2, M)] }, ['Cobrar']],
    ['proveedor sin llegada', { detalles: [parada('p1', 2, M)], paradasProveedor: [prov('s1', 1)] }, ['¡Llegué!']],
    ['proveedor con llegada: no vuelve a decir ¡Llegué!', { detalles: [parada('p1', 2, M)], paradasProveedor: [prov('s1', 1, M)] }, []],
    ['después del proveedor resuelto sigue la entrega marcada', { detalles: [parada('p1', 2, M)], paradasProveedor: [prov('s1', 1, { ...M, estado: HECHO })] }, ['Entregar']],
    ['con el viaje sin iniciar no se entrega', { estado: 1, detalles: [parada('p1', 1, M)] }, ['Iniciar recorrido']],
    ['maneja otro: no hay botón', { choferId: 'u2', detalles: [parada('p1', 1, M)] }, []],
  ])('%s', async (_n, o, espera) => {
    await abrirViaje(hoja(o), progreso)
    expect(fijo()).toEqual(espera)
  })

  it('cobro del final: sin llegada y con llegada, junto a "Cerrar viaje"', async () => {
    const hechas = [parada('p1', 1, { estado: HECHO })]
    const vista = await abrirViaje(hoja({ detalles: hechas, paradasCobro: [cobro('c1', 2)] }), progreso)
    expect(fijo()).toEqual(['¡Llegué!', 'Cerrar viaje'])
    vista.unmount()
    useHojaRutaGuardada.getState().borrar()
    await abrirViaje(hoja({ detalles: hechas, paradasCobro: [cobro('c1', 2, M)] }), progreso)
    expect(fijo()).toEqual(['Cobrar', 'Cerrar viaje'])
  })

  it('tocar ¡Llegué!, volver y tocar "Entregar" abre la misma parada y deja una sola llegada', async () => {
    await abrirViaje()
    await userEvent.press(botonFijo('¡Llegué!'))
    expect(screen.getByLabelText('Llegué')).toBeTruthy()
    await userEvent.press(screen.getByLabelText('Volver'))
    expect(fijo()).toEqual(['Entregar'])
    await userEvent.press(botonFijo('Entregar'))
    expect(within(screen.getByLabelText('Llegué')).getAllByText(/Calle p1/).length).toBeGreaterThan(0)
    expect(cola()).toEqual([['llegada', ['p1']]])
  })

  it('"Volver más tarde" en una parada marcada borra la llegada: cuando le vuelve a tocar dice ¡Llegué!', async () => {
    await abrirViaje(hoja({ detalles: [parada('p1', 1, M), parada('p2', 2)] }))
    await userEvent.press(botonFijo('Entregar'))
    await userEvent.press(screen.getByRole('button', { name: 'Volver más tarde' }))
    expect(fijo()).toEqual(['¡Llegué!']) // p2
    await userEvent.press(screen.getByLabelText(/^Ir ahora a la parada 1/))
    expect(fijo()).toEqual(['¡Llegué!']) // p1 again
    await userEvent.press(botonFijo('¡Llegué!'))
    expect(cola().at(-1)).toEqual(['llegada', ['p1']])
    await userEvent.press(screen.getByLabelText('Volver'))
    expect(fijo()).toEqual(['Entregar'])
  })

  it('dos pedidos del mismo cliente: la llegada vale para los dos, el segundo también dice "Entregar"', async () => {
    const k = { clienteNombre: 'Kiosco', direccion: 'Calle 1' }
    await abrirViaje(hoja({ detalles: [parada('p1', 1, k), parada('p2', 2, k), parada('p3', 3)] }))
    await userEvent.press(botonFijo('¡Llegué!'))
    expect(cola()).toEqual([['llegada', ['p1', 'p2']]])
    await userEvent.press(screen.getByLabelText('Volver'))
    act(() => { encolarAccion('u1', { tipo: 'noEntrega', clave: 'r1', hojaDeRutaId: 'h1', paradaId: 'p1', clienteNombre: 'A', cuerpo: { claveIdempotencia: 'r1', entregado: false, motivoRechazo: 'Cerrado' } } as never) })
    await waitFor(() => expect(avance().lugar).toBe('Parada 2 de 3'))
    expect(fijo()).toEqual(['Entregar'])
  })
})
