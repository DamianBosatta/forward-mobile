import React from 'react'
import { Linking, Platform, StyleSheet } from 'react-native'
import { onlineManager, QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, userEvent, waitFor, within } from '@testing-library/react-native'
import { useAuthStore } from '@/features/auth/store/auth.store'
import { useHojaRutaGuardada } from '@/features/logistica/store/hojaRutaGuardada.store'
import { useLogisticaStore } from '@/features/logistica/store/logistica.store'
import { leerCola, quitarDeCola } from '@/features/logistica/cola/colaConsola'
import { conTema } from '@/core/ui/fw/__testing__/tema'
import { reiniciarCamara } from '@/features/logistica/__testing__/camara'
import { confirmarEntrega, conSubidaDeFotos, fotoDelRemito } from '@/features/logistica/__testing__/confirmar'
import { themeColors } from '@/libs/theme'
import { FORM_MAX_WIDTH } from '@/core/ui/fw/FormContainer'
import { urlComoLlegar, destinoDeGuia } from '../hojaDeRuta'
import { AvisadoVentas } from '../AvisadoVentas'
import { EntregaLista } from '../EntregaLista'
import ConsolaChoferScreen from '@/app/(tabs)/logistica/consola'

/** Guía de Google Maps a la próxima parada y vuelta al depósito (S1, S2, C10). */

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
  useFocusEffect: (cb: () => void) => { require('react').useEffect(cb, []) },
}))
jest.mock('@/features/logistica/components/PedidoDetalleModal', () => ({ PedidoDetalleModal: () => null }))
jest.mock('@/features/pedidos/lib/sharePdf', () => ({ sharePdf: jest.fn() }))
jest.mock('expo-camera', () => require('@/features/logistica/__testing__/camara').expoCameraSimulada)

const guia = (destino: string) => `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(destino)}&travelmode=driving&dir_action=navigate`
const DEBAJO = 'Abre Google Maps con la ruta.'
const ULTIMA = 'Era la última parada. Cerrá el viaje cuando llegues al depósito, así queda guardada la vuelta.'
const NO_ABRIO = 'No se pudo abrir esa aplicación en el equipo.'

const parada = (o: { id: string } & Record<string, unknown>) => ({
  ventaId: 'v', telefono: '', cantidadBultos: 1, latitud: 0, longitud: 0, estado: 1, montoTotal: 1000, clienteNombre: `Cliente ${o.id}`, ...o,
})
const P1 = parada({ id: 'p1', orden: 1, direccion: 'Tarantino 1898' })
const P2 = parada({ id: 'p2', orden: 2, direccion: 'Av. del Valle 89' })
const hoja = (o: Record<string, unknown> = {}) => ({
  id: 'h1', choferId: 'u1', choferNombre: 'Carlos', vehiculoId: 'x', vehiculoPatente: 'AB 123 CD',
  estado: 2, fechaSalida: '2026-10-07T11:00:00Z', rutaCalculada: true, distanciaTotalMetros: 0, exigeFotoRemitoAlEntregar: false,
  detalles: [P1, P2], ...o,
})

function pintar(h: Record<string, unknown>) {
  mockGet.mockImplementation((url: string) =>
    url.endsWith('/hojas-ruta/h1') ? Promise.resolve(h)
      : url.includes('hojas-ruta?') ? Promise.resolve([{ id: 'h1' }])
      : url.endsWith('/medios-cobro') ? Promise.resolve([{ id: 'm-ef', nombre: 'Efectivo', tipo: 'Efectivo' }])
      : Promise.reject(new Error(`sin respuesta: ${url}`)),
  )
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(<QueryClientProvider client={qc}><ConsolaChoferScreen /></QueryClientProvider>)
}

async function entregar() {
  await userEvent.press(await screen.findByLabelText('¡Llegué!'))
  await userEvent.press(await screen.findByLabelText('Entregué todo'))
  await userEvent.press(screen.getByLabelText('No'))
  await userEvent.press(screen.getByLabelText('Continuar'))
  await fotoDelRemito()
  await confirmarEntrega()
  await screen.findByLabelText('Entrega lista')
}
async function noEntregar() {
  await userEvent.press(await screen.findByLabelText('¡Llegué!'))
  await userEvent.press(await screen.findByLabelText('No pude entregar'))
  await userEvent.press(await screen.findByLabelText('Dirección incorrecta'))
  await userEvent.press(screen.getByLabelText('Avisar a Ventas'))
  await screen.findByText('Listo, avisamos a Ventas')
}

let abrirUrl: jest.SpyInstance
const abiertas = () => abrirUrl.mock.calls.map(([u]) => String(u))

beforeEach(() => {
  conTema('light')
  reiniciarCamara()
  onlineManager.setOnline(true)
  useAuthStore.setState({
    user: { id: 'u1', username: 'c', nombre: 'Carlos', apellido: 'C', roles: [], permissions: [{ module: 'MOD_VIAJES', canRead: true, canUpdate: true }] },
  } as never)
  useLogisticaStore.getState().clearActiveTrip()
  useHojaRutaGuardada.getState().borrar()
  for (const a of leerCola('u1')) quitarDeCola('u1', a.clave)
  mockPost.mockReset()
  mockPost.mockResolvedValue(true)
  conSubidaDeFotos(mockPost)
  abrirUrl = jest.spyOn(Linking, 'openURL').mockReset().mockResolvedValue(undefined)
})
afterEach(() => onlineManager.setOnline(true))

describe('S1: destino y enlace de la guía', () => {
  it('con guía, el enlace de Google Maps arranca navegando, en Android y en iOS', () => {
    expect(urlComoLlegar(' Tarantino 1898 ', { guiar: true })).toBe(guia('Tarantino 1898'))
  })

  it('"Cómo llegar" sigue como antes: sin modo navegación', () => {
    const url = urlComoLlegar('Tarantino 1898')
    expect(url).not.toContain('dir_action')
    expect(url).toMatch(Platform.OS === 'ios' ? /^maps:\/\/\?daddr=/ : /maps\/dir\/\?api=1&destination=/)
  })

  it('usa el punto del mapa cuando la parada tiene coordenadas válidas', () => {
    expect(destinoDeGuia({ parada: { ...P1, latitud: -38.0055, longitud: -57.5426 } as never })).toBe('-38.0055,-57.5426')
    expect(destinoDeGuia({ cobro: { direccion: 'Luro 1', clienteNombre: 'A', latitud: -38, longitud: -57 } as never })).toBe('-38,-57')
    expect(destinoDeGuia({ proveedor: { direccion: 'Luro 2', proveedorNombre: 'B', latitud: -38, longitud: -57 } as never })).toBe('-38,-57')
  })

  it.each([[0, 0], [0, -57], [-38, 0], [null, null], [-38, null], [91, 10], [10, 181], [Number.NaN, 10]])('sin punto válido (%p, %p) usa la dirección escrita', (latitud, longitud) => {
    expect(destinoDeGuia({ parada: { ...P1, latitud, longitud } as never })).toBe('Tarantino 1898')
  })
})

describe('S1: "Siguiente entrega"', () => {
  it('no abre Google Maps sola; al tocar el botón abre la guía a la parada que sigue y cierra la pantalla', async () => {
    pintar(hoja())
    await entregar()
    expect(screen.getByText(DEBAJO)).toBeTruthy()
    expect(abrirUrl).not.toHaveBeenCalled()
    await userEvent.press(screen.getByLabelText('Siguiente entrega'))
    expect(abiertas()).toEqual([guia('Av. del Valle 89')])
    expect(screen.queryByLabelText('Entrega lista')).toBeNull()
  })

  it.each([
    ['con dirección, la dirección va primero y el cliente debajo', 'Av. del Valle 89', ['Av. del Valle 89', 'Cliente p2']],
    ['sin dirección queda el cliente una sola vez', '', ['Cliente p2']],
  ])('"Sigue" %s', async (_, direccion, esperado) => {
    pintar(hoja({ detalles: [P1, { ...P2, direccion }] }))
    await entregar()
    const sigue = within(within(screen.getByTestId('entrega-lista-modal')).getByLabelText('Próxima parada'))
    expect(sigue.getAllByText(/Valle|Cliente/).map((t) => t.props.children)).toEqual(esperado)
  })

  it('si Google Maps no abre, sigue a la próxima parada y avisa', async () => {
    abrirUrl.mockRejectedValue(new Error('sin app'))
    pintar(hoja())
    await entregar()
    await userEvent.press(screen.getByLabelText('Siguiente entrega'))
    expect(await screen.findByText(NO_ABRIO)).toBeTruthy()
    expect(screen.queryByLabelText('Entrega lista')).toBeNull()
    expect(screen.getByLabelText('Próxima parada')).toBeTruthy()
  })

  it.each([
    ['cobro', { paradasCobro: [{ id: 'c1', orden: 2, estado: 1, clienteNombre: 'Kiosco', direccion: 'Cobro 22', montoCobrar: 10 }] }, 'Cobro 22'],
    ['proveedor', { paradasProveedor: [{ id: 'v1', orden: 2, estado: 1, proveedorNombre: 'Molino', direccion: null, tarea: 1, latitud: -38, longitud: -57 }] }, '-38,-57'],
  ])('también cuando lo que sigue es un %s', async (_, extra, destino) => {
    pintar(hoja({ detalles: [P1], ...extra }))
    await entregar()
    expect(screen.getByText(DEBAJO)).toBeTruthy()
    await userEvent.press(screen.getByLabelText('Siguiente parada'))
    expect(abiertas()).toEqual([guia(destino)])
  })

  it('sin señal guía a la que sigue, aunque la entrega quede en la cola', async () => {
    onlineManager.setOnline(false)
    useHojaRutaGuardada.getState().guardar(hoja() as never)
    useLogisticaStore.getState().setActiveTripId('h1')
    pintar(hoja())
    await entregar()
    expect(leerCola('u1').map((a) => a.tipo)).toEqual(['llegada', 'entrega'])
    await userEvent.press(screen.getByLabelText('Siguiente entrega'))
    expect(abiertas()).toEqual([guia('Av. del Valle 89')])
  })

  it('"Atrás" cierra la pantalla sin abrir Google Maps', () => {
    const onSiguiente = jest.fn()
    const onCerrar = jest.fn()
    render(<EntregaLista parada={P1 as never} cobrado={0} piezas={1} hechas={1} total={2} siguiente={{ parada: P2 as never, numero: 2 }} onSiguiente={onSiguiente} onCerrar={onCerrar} onTermine={jest.fn()} />)
    fireEvent(screen.getByTestId('entrega-lista-modal'), 'requestClose')
    expect(onCerrar).toHaveBeenCalled()
    expect(onSiguiente).not.toHaveBeenCalled()
  })
})

describe('S1: "Listo, avisamos a Ventas"', () => {
  it('es el mismo paso: el botón abre la guía a la que sigue', async () => {
    pintar(hoja())
    await noEntregar()
    expect(screen.getByText(DEBAJO)).toBeTruthy()
    expect(abrirUrl).not.toHaveBeenCalled()
    await userEvent.press(screen.getByLabelText('Siguiente entrega'))
    expect(abiertas()).toEqual([guia('Av. del Valle 89')])
    expect(screen.queryByText('Listo, avisamos a Ventas')).toBeNull()
  })

  it('en la última parada ofrece volver al depósito y terminar el viaje', async () => {
    pintar(hoja({ detalles: [P1], depositoDireccion: 'Depósito 500' }))
    await noEntregar()
    expect(screen.getByText(`Lo reprograman. ${ULTIMA}`)).toBeTruthy()
    await userEvent.press(screen.getByLabelText('Volver al depósito'))
    expect(abiertas()).toEqual([guia('Depósito 500')])
  })

  it('"Atrás" cierra sin abrir Google Maps', () => {
    const onSiguiente = jest.fn()
    const onCerrar = jest.fn()
    render(<AvisadoVentas siguiente={{ parada: P2 as never, numero: 2 }} onSiguiente={onSiguiente} onCerrar={onCerrar} onTermine={jest.fn()} />)
    fireEvent(screen.getByTestId('avisado-ventas-modal'), 'requestClose')
    expect(onCerrar).toHaveBeenCalled()
    expect(onSiguiente).not.toHaveBeenCalled()
  })
})

describe('S2: después de la última parada', () => {
  const ultima = (deposito: Record<string, unknown>) => hoja({ detalles: [P1], ...deposito })

  it('"Volver al depósito" guía al punto del depósito del viaje, no al del perfil', async () => {
    useAuthStore.setState({ user: { ...useAuthStore.getState().user, depositoLatitude: -10, depositoLongitude: -10 } } as never)
    pintar(ultima({ depositoDireccion: 'Depósito 500', depositoLatitud: -38.1, depositoLongitud: -57.6 }))
    await entregar()
    expect(screen.getByText(ULTIMA)).toBeTruthy()
    expect(abrirUrl).not.toHaveBeenCalled()
    await userEvent.press(screen.getByLabelText('Volver al depósito'))
    expect(abiertas()).toEqual([guia('-38.1,-57.6')])
    expect(screen.queryByLabelText('Entrega lista')).toBeNull()
    expect(screen.getByLabelText('Cerrar viaje')).toBeTruthy()
  })

  it('sin punto usa la dirección escrita del depósito', async () => {
    pintar(ultima({ depositoDireccion: 'Depósito 500', depositoLatitud: null, depositoLongitud: null }))
    await entregar()
    await userEvent.press(screen.getByLabelText('Volver al depósito'))
    expect(abiertas()).toEqual([guia('Depósito 500')])
  })

  it('la vuelta se puede saltear: "Terminé el viaje" pide cerrar sin abrir el mapa', async () => {
    pintar(ultima({ depositoDireccion: 'Depósito 500' }))
    await entregar()
    await userEvent.press(screen.getByLabelText('Terminé el viaje'))
    expect(await screen.findByText('¿Cerrar el viaje?')).toBeTruthy()
    expect(abrirUrl).not.toHaveBeenCalled()
  })

  it.each([[{}], [{ depositoDireccion: ' ', depositoLatitud: null, depositoLongitud: null }]])('sin depósito (%p) no ofrece volver y "Terminé el viaje" sigue', async (deposito) => {
    pintar(ultima(deposito))
    await entregar()
    expect(screen.queryByLabelText('Volver al depósito')).toBeNull()
    await userEvent.press(screen.getByLabelText('Terminé el viaje'))
    expect(await screen.findByText('¿Cerrar el viaje?')).toBeTruthy()
  })

  it('si Google Maps no abre, cierra la pantalla y avisa', async () => {
    abrirUrl.mockRejectedValue(new Error('sin app'))
    pintar(ultima({ depositoDireccion: 'Depósito 500' }))
    await entregar()
    await userEvent.press(screen.getByLabelText('Volver al depósito'))
    await waitFor(() => expect(screen.getByText(NO_ABRIO)).toBeTruthy())
  })

  it('sin señal el depósito sale de la hoja guardada en el teléfono', async () => {
    onlineManager.setOnline(false)
    const h = ultima({ depositoDireccion: 'Depósito 500' })
    useHojaRutaGuardada.getState().guardar(h as never)
    useLogisticaStore.getState().setActiveTripId('h1')
    pintar(h)
    await entregar()
    await userEvent.press(screen.getByLabelText('Volver al depósito'))
    expect(abiertas()).toEqual([guia('Depósito 500')])
  })
})

describe.each(['light', 'dark'] as const)('el paso que sigue, tema %s', (tema) => {
  afterAll(() => mockAncho.mockReturnValue(390))
  const columnas = () => screen.UNSAFE_root.findAll((n) => typeof n.type === 'string' && StyleSheet.flatten(n.props.style)?.maxWidth === FORM_MAX_WIDTH)
  it.each([[390, 0], [800, 2]])('a %p de ancho: fondo del tema, botones y columna', (ancho, esperadas) => {
    conTema(tema)
    mockAncho.mockReturnValue(ancho)
    const pasos = { onSiguiente: jest.fn(), onCerrar: jest.fn(), onDeposito: jest.fn(), onTermine: jest.fn() }
    const { rerender } = render(<AvisadoVentas siguiente={null} {...pasos} />)
    expect(StyleSheet.flatten(screen.getByLabelText('Avisamos a Ventas').props.style).backgroundColor).toBe(themeColors[tema].bg)
    expect(screen.getByLabelText('Volver al depósito')).toBeTruthy()
    expect(screen.getByLabelText('Terminé el viaje')).toBeTruthy()
    expect(columnas()).toHaveLength(esperadas)
    rerender(<AvisadoVentas siguiente={{ parada: P1 } as never} {...pasos} />)
    expect(screen.getByLabelText('Siguiente entrega')).toBeTruthy()
    expect(screen.getByText(DEBAJO)).toBeTruthy()
    expect(columnas()).toHaveLength(esperadas)
  })
})
