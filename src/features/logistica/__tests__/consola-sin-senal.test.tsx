import React from 'react'
import { onlineManager, QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, render, screen, userEvent, waitFor, within } from '@testing-library/react-native'
import { ApiError } from '@/core/api/client'
import { useAuthStore } from '@/core/auth/store/auth.store'
import { useLogisticaStore } from '@/features/logistica/store/logistica.store'
import { useHojaRutaGuardada } from '@/features/logistica/store/hojaRutaGuardada.store'
import { diaArgentina } from '@/core/utils/fecha'
import { conTema } from '@/core/ui/fw/__testing__/tema'
import { reiniciarCamara } from '@/features/logistica/__testing__/camara'
import { confirmarEntrega, conSubidaDeFotos, fotoDelRemito, noSumarOtroCobro, REMITO_URL } from '@/features/logistica/__testing__/confirmar'
import { encolarAccion, leerCola, quitarDeCola } from '../cola'
import { cambiarEstado } from '../cola/colaConsola'
import { storage } from '@/core/utils/storage'
import ConsolaChoferScreen from '../../../../app/(tabs)/logistica/consola'

/**
 * Consola del chofer sin señal (chofer-01-viaje--sin-senal, chofer-07-estados): lo que se reporta sin conexión queda
 * en el teléfono con la misma clave de idempotencia, la parada pasa a hechas y la píldora cuenta lo que espera.
 */

const mockGet = jest.fn()
const mockPost = jest.fn()
jest.mock('@/core/api/client', () => ({
  ...jest.requireActual('@/core/api/client'),
  API_URL: 'http://api.test',
  api: { get: (url: string) => mockGet(url), post: (url: string, body?: unknown) => (url.endsWith('/llegadas') ? Promise.resolve([]) : mockPost(url, body)) }, // "¡Llegué!" (its own tests: llegadas.test)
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
const mockArchivos = new Set<string>()
jest.mock('expo-file-system/legacy', () => ({
  documentDirectory: 'file:///docs/',
  makeDirectoryAsync: jest.fn(async () => undefined),
  copyAsync: jest.fn(async ({ to }: { from: string; to: string }) => { mockArchivos.add(to) }),
  getInfoAsync: jest.fn(async (uri: string) => ({ exists: mockArchivos.has(uri) })),
  deleteAsync: jest.fn(async (uri: string) => { mockArchivos.delete(uri) }),
}))

const parada = (o: { id: string } & Record<string, unknown>) => ({
  ventaId: 'v', telefono: '', cantidadBultos: 1, latitud: 0, longitud: 0, estado: 1, montoTotal: 1000, ...o,
})
const HOJA = {
  id: 'h1', choferId: 'u1', choferNombre: 'Carlos', vehiculoId: 'x', vehiculoPatente: 'AB 123 CD',
  estado: 2, fechaSalida: '2026-10-07T11:00:00Z', rutaCalculada: true, distanciaTotalMetros: 0, exigeFotoRemitoAlEntregar: false,
  detalles: [
    parada({ id: 'p1', ventaId: 'v1', orden: 1, direccion: 'Tarantino 1898', clienteNombre: 'Abel' }),
    parada({ id: 'p2', ventaId: 'v2', orden: 2, direccion: 'Av. del Valle 89', clienteNombre: 'Chela' }),
  ],
}
const MEDIOS = [{ id: 'm-ef', nombre: 'Efectivo', tipo: 'Efectivo' }]
const RENGLONES = [
  { ventaDetalleId: 'd1', productoId: 'pr1', productoNombre: 'Aceite 900 ml', cantidadVendida: 6, cantidadDevuelta: 0, cantidadDisponible: 6, precioUnitario: 100 },
]

/** El viaje se baja con señal (sin ella la consulta queda en pausa) y recién después se corta: así llega el chofer a un túnel. */
async function pintar(hoja: Record<string, unknown> = HOJA, cortarSenal = true, medios: unknown = MEDIOS) {
  useAuthStore.setState({
    user: { id: 'u1', username: 'c', nombre: 'Carlos', apellido: 'C', roles: [], permissions: [{ module: 'MOD_VIAJES', canRead: true, canUpdate: true }] },
  } as never)
  mockGet.mockImplementation((url: string) =>
    url.endsWith('/hojas-ruta/h1') ? Promise.resolve(hoja)
      : url.includes('hojas-ruta?') ? Promise.resolve([{ id: 'h1' }])
      : url.endsWith('/medios-cobro') ? Promise.resolve(medios)
      : url.endsWith('/hojas-ruta/h1/paradas/p1/lineas') ? Promise.resolve(RENGLONES)
      : Promise.reject(new Error(`sin respuesta: ${url}`)),
  )
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  act(() => onlineManager.setOnline(true))
  const vista = render(<QueryClientProvider client={qc}><ConsolaChoferScreen /></QueryClientProvider>)
  await screen.findByLabelText('¡Llegué!')
  if (cortarSenal) act(() => onlineManager.setOnline(false))
  return vista
}

/** La hoja de otro chofer: se mira, no se reporta. */
async function pintarAjena() {
  useAuthStore.setState({ user: { id: 'u2', username: 'o', nombre: 'Oscar', apellido: 'O', roles: [], permissions: [{ module: 'MOD_VIAJES', canRead: true }] } } as never)
  mockGet.mockImplementation((url: string) => (url.endsWith('/hojas-ruta/h1') ? Promise.resolve(HOJA) : Promise.resolve([])))
  render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><ConsolaChoferScreen /></QueryClientProvider>)
  await screen.findAllByText('Tarantino 1898')
}

const ENTREGAR = '/api/v1/Logistica/hojas-ruta/h1/paradas/p1/entregar'
const llamadasA = (url: string) => mockPost.mock.calls.filter(([u]) => u === url)

async function abrirEntrega(devuelve = false) {
  await userEvent.press(await screen.findByLabelText('¡Llegué!'))
  await userEvent.press(await screen.findByLabelText('Entregué todo'))
  if (!devuelve) await userEvent.press(screen.getByLabelText('No'))
}
const continuar = () => userEvent.press(screen.getByLabelText('Continuar'))
/** Sin cobro: del cobro al paso Confirmar (quién recibió escrito), donde está "Confirmar entrega". */
async function alResumen(receptor = 'Abel', cortarSenal = true) {
  // Un cobro en efectivo: sin cobro de dinero haría falta la foto del remito, que se sube en el acto y necesita señal.
  await userEvent.press(screen.getByLabelText('Efectivo'))
  await userEvent.type(screen.getByLabelText('Monto del cobro 1'), '1000')
  if (cortarSenal) act(() => onlineManager.setOnline(false))
  await continuar()
  await noSumarOtroCobro()
  await userEvent.type(screen.getByLabelText('Quién recibió'), receptor)
}
async function cerrarListo() {
  await screen.findByLabelText('Entrega lista')
  await userEvent.press(screen.getByLabelText('Siguiente entrega'))
}

/** The reports of the queue: what "¡Llegué!" leaves in it is checked in llegadas.test. */
const reportes = () => leerCola('u1').filter((a) => a.tipo !== 'llegada')

beforeEach(() => {
  jest.clearAllMocks()
  useLogisticaStore.getState().reset()
  conTema('light')
  reiniciarCamara()
  for (const a of leerCola('u1')) quitarDeCola('u1', a.clave)
  // Stop keys live on the phone now (RED-08): each test starts without the previous one's keys.
  storage.remove('consola-claves:u1')
})
afterEach(() => {
  act(() => onlineManager.setOnline(true))
})

describe('Consola del chofer sin señal', () => {
  it('avisa que se puede seguir trabajando y que se manda solo cuando vuelva', async () => {
    await pintar()
    expect(await screen.findByText(/Seguí trabajando: se manda solo cuando vuelva/)).toBeTruthy()
    expect(screen.queryByText(/necesitás conexión/)).toBeNull()
  })

  /** MR-R6-01: the trip comes from the sheet saved on the phone, which was saved on `guardadaEl`. */
  async function conHojaGuardadaEl(guardadaEl: string) {
    await pintar()
    act(() => {
      useLogisticaStore.getState().setActiveTripId('h1')
      useHojaRutaGuardada.setState({ hoja: HOJA as never, guardadaEl })
    })
  }

  it('MR-R6-01: offline with a sheet saved on another day, it shows the sheet and its date', async () => {
    await conHojaGuardadaEl('2026-10-06')
    expect(await screen.findByText(/Hoja del 06\/10\/2026, sin conexión/)).toBeTruthy()
    expect(screen.getByLabelText('¡Llegué!')).toBeTruthy()
  })

  it("MR-R6-01: offline with today's saved sheet, there is no date notice", async () => {
    await conHojaGuardadaEl(diaArgentina(Date.now()))
    expect(await screen.findByText(/Seguí trabajando: se manda solo cuando vuelva/)).toBeTruthy()
    expect(screen.queryByText(/Hoja del /)).toBeNull()
  })

  it('una entrega sin señal no llama al servidor: queda guardada con su clave y su cuerpo, y lo dice', async () => {
    await pintar(HOJA, false)
    await abrirEntrega()
    await alResumen()
    await confirmarEntrega()
    await screen.findByLabelText('Entrega lista')
    expect(mockPost).not.toHaveBeenCalled()
    expect(screen.getByText('Entrega guardada en el teléfono. Se manda sola cuando haya señal.')).toBeTruthy()
    const cola = reportes()
    expect(cola).toHaveLength(1)
    expect(cola[0]).toMatchObject({
      tipo: 'entrega', hojaDeRutaId: 'h1', paradaId: 'p1', clienteNombre: 'Abel', estado: { tipo: 'esperando', intentos: 0 },
      cuerpo: { claveIdempotencia: cola[0].clave, nombreReceptor: 'Abel' },
    })
  })

  it('al volver al viaje la parada ya está hecha, el progreso avanza y la píldora cuenta la acción con "Ver"', async () => {
    await pintar(HOJA, false)
    await abrirEntrega()
    await alResumen()
    await confirmarEntrega()
    await cerrarListo()
    expect(await screen.findByText('1 de 2 paradas')).toBeTruthy()
    expect(screen.getByLabelText('2 acciones esperando señal')).toBeTruthy()
    await userEvent.press(screen.getByLabelText('Ver las acciones esperando señal'))
    const hoja = await screen.findByLabelText('Acciones esperando señal')
    expect(within(hoja).getByText('Entrega y cobro')).toBeTruthy()
    expect(within(hoja).getByText('Abel · cobrado $ 1.000,00')).toBeTruthy()
  })

  it('la lista dice qué se hizo: entrega, cobro y devolución, con lo cobrado', async () => {
    // Renglones y medios de cobro se bajan con señal; la señal se corta antes de confirmar.
    await pintar(HOJA, false)
    await abrirEntrega(true)
    await userEvent.press(screen.getByLabelText('Sí'))
    await userEvent.press(await screen.findByLabelText('Sumar una de Aceite 900 ml'))
    await continuar()
    await userEvent.press(await screen.findByLabelText('Seguir con el cobro'))
    await userEvent.press(await screen.findByLabelText('Efectivo'))
    act(() => onlineManager.setOnline(false))
    await userEvent.type(screen.getByLabelText('Monto del cobro 1'), '500')
    await continuar()
    await noSumarOtroCobro()
    await userEvent.type(screen.getByLabelText('Quién recibió'), 'Abel')
    await confirmarEntrega()
    await cerrarListo()
    await userEvent.press(await screen.findByLabelText('Ver las acciones esperando señal'))
    const hoja = await screen.findByLabelText('Acciones esperando señal')
    expect(within(hoja).getByText('Entrega, cobro y devolución')).toBeTruthy()
    expect(within(hoja).getByText(/Abel · cobrado/)).toBeTruthy()
  })

  it('"No pude entregar" sin señal se guarda para reportar-parada, avisa que quedó guardado y la parada pasa a hechas', async () => {
    await pintar()
    await userEvent.press(await screen.findByLabelText('¡Llegué!'))
    await userEvent.press(await screen.findByLabelText('No pude entregar'))
    await userEvent.press(screen.getByLabelText('Cerrado o sin nadie'))
    await userEvent.press(screen.getByLabelText('Avisar a Ventas'))
    expect(mockPost).not.toHaveBeenCalled()
    expect(await screen.findByText(/Guardado sin señal/)).toBeTruthy()
    expect(reportes()).toEqual([
      expect.objectContaining({ tipo: 'noEntrega', paradaId: 'p1', cuerpo: expect.objectContaining({ entregado: false, motivoRechazo: 'Cerrado o sin nadie' }) }),
    ])
    expect(await screen.findByLabelText('2 acciones esperando señal')).toBeTruthy()
    expect(screen.queryByLabelText('¡Llegué!')).toBeTruthy() // la próxima parada pasa a ser la de Chela
    expect(screen.getByText('Chela')).toBeTruthy()
  })

  it('con señal sigue llamando al servidor y no guarda nada', async () => {
    mockPost.mockResolvedValue({ paradaId: 'p1', repetida: false })
    await pintar(HOJA, false)
    await abrirEntrega()
    await alResumen('Abel', false)
    await confirmarEntrega()
    await cerrarListo()
    expect(llamadasA(ENTREGAR)).toHaveLength(1)
    expect(reportes()).toEqual([])
    expect(screen.queryByLabelText(/esperando señal/)).toBeNull()
  })

  it('F503: con señal pero con entregas esperando en la cola, la entrega se encola detrás y no se manda adelante', async () => {
    encolarAccion('u1', {
      tipo: 'entrega', clave: 'k-anterior', hojaDeRutaId: 'h1', paradaId: 'p0', clienteNombre: 'Previa',
      cuerpo: { claveIdempotencia: 'k-anterior' }, cobrado: 0, conDevolucion: false,
    })
    await pintar(HOJA, false)
    await abrirEntrega()
    await alResumen('Abel', false)
    await confirmarEntrega()
    await screen.findByLabelText('Entrega lista')
    expect(llamadasA(ENTREGAR)).toHaveLength(0)
    expect(reportes().map((a) => a.paradaId)).toEqual(['p0', 'p1'])
  })

  it('si el pedido no llega aunque el teléfono crea tener señal, la entrega también queda guardada', async () => {
    mockPost.mockRejectedValueOnce(new TypeError('Network request failed'))
    await pintar(HOJA, false)
    await abrirEntrega()
    await alResumen('Abel', false)
    await confirmarEntrega()
    await screen.findByLabelText('Entrega lista')
    expect(reportes()).toHaveLength(1)
    expect(screen.getByText('Entrega guardada en el teléfono. Se manda sola cuando haya señal.')).toBeTruthy()
  })

  it('RED-08: a delivery that times out is queued with the same stop key, as if there were no signal', async () => {
    mockPost.mockRejectedValueOnce(Object.assign(new Error('Aborted'), { name: 'AbortError' }))
    await pintar(HOJA, false)
    await abrirEntrega()
    await alResumen('Abel', false)
    await confirmarEntrega()
    await screen.findByLabelText('Entrega lista')
    const cola = reportes()
    expect(cola).toHaveLength(1)
    expect(cola[0].clave).toBe((llamadasA(ENTREGAR)[0][1] as { claveIdempotencia: string }).claveIdempotencia)
  })

  it.each([502, 503, 504])('S11: a %i (the API is down) queues the delivery with the same stop key, like a timeout', async (estado) => {
    mockPost.mockRejectedValueOnce(new ApiError(estado, 'El servidor no está disponible.'))
    await pintar(HOJA, false)
    await abrirEntrega()
    await alResumen('Abel', false)
    await confirmarEntrega()
    await screen.findByLabelText('Entrega lista')
    const cola = reportes()
    expect(cola).toHaveLength(1)
    expect(cola[0].clave).toBe((llamadasA(ENTREGAR)[0][1] as { claveIdempotencia: string }).claveIdempotencia)
  })

  it.each([502, 503, 504])('S11: a %i on "No pude entregar" queues the report too', async (estado) => {
    await pintar(HOJA, false)
    await userEvent.press(await screen.findByLabelText('¡Llegué!'))
    await userEvent.press(await screen.findByLabelText('No pude entregar'))
    await userEvent.press(screen.getByLabelText('Cerrado o sin nadie'))
    mockPost.mockRejectedValue(new ApiError(estado, 'El servidor no está disponible.'))
    await userEvent.press(screen.getByLabelText('Avisar a Ventas'))
    expect(await screen.findByText(/Guardado sin señal/)).toBeTruthy()
    expect(reportes()).toEqual([expect.objectContaining({ tipo: 'noEntrega', paradaId: 'p1' })])
  })

  it('no se puede finalizar el viaje mientras queden acciones sin mandar', async () => {
    await pintar({ ...HOJA, detalles: [HOJA.detalles[0]] }, false)
    await abrirEntrega()
    await alResumen()
    await confirmarEntrega()
    await screen.findByLabelText('Entrega lista')
    await userEvent.press(screen.getByLabelText('Terminé el viaje'))
    expect(screen.queryByText('¿Cerrar el viaje?')).toBeNull()
    expect(screen.getByText('Falta mandar 1 acción: esperá la señal para cerrar el viaje.')).toBeTruthy()
  })

  it.each([
    ['the server takes it', () => mockPost.mockResolvedValue({ paradaId: 'p1', repetida: false })],
    ['the server already had it', () => mockPost.mockRejectedValue(new ApiError(409, 'La parada ya fue reportada.', [], 'ParadaYaReportada'))],
  ])('RED-01: re-reporting a stop online drops what was left for review for it (%s), so it no longer blocks closing', async (_caso, responder) => {
    encolarAccion('u1', {
      tipo: 'entrega', clave: 'k-viejo', hojaDeRutaId: 'h1', paradaId: 'p1', clienteNombre: 'Abel',
      cuerpo: { claveIdempotencia: 'k-viejo' }, cobrado: 1000, conDevolucion: false,
    })
    cambiarEstado('u1', 'k-viejo', { tipo: 'revisar', mensaje: 'La conexión tardó demasiado.' })
    responder()
    await pintar(HOJA, false)
    await abrirEntrega()
    await alResumen('Abel', false)
    await confirmarEntrega()
    await waitFor(() => expect(llamadasA(ENTREGAR)).toHaveLength(1))
    await waitFor(() => expect(reportes()).toEqual([]))
  })

  describe('remito photo without signal (MR-05)', () => {
    const SUBIR = '/api/v1/Media/upload-entrega'
    /** Without payment ("Continuar" with no line) straight to closing, where the signed remito photo is mandatory. */
    async function sinCobroAlCierre(cortarSenal: boolean) {
      await pintar(HOJA, false)
      await abrirEntrega()
      if (cortarSenal) act(() => onlineManager.setOnline(false))
      await continuar()
    }

    it('offline, a delivery without payment closes with the photo kept on the phone and is queued without uploading anything', async () => {
      await sinCobroAlCierre(true)
      await fotoDelRemito()
      expect(screen.getByText(/Foto pendiente de subir/)).toBeTruthy()
      await confirmarEntrega()
      await screen.findByLabelText('Entrega lista')
      expect(mockPost).not.toHaveBeenCalled()
      const [a] = reportes()
      expect(a).toMatchObject({ tipo: 'entrega', paradaId: 'p1', estado: { tipo: 'esperando', intentos: 0 }, fotoRemitoPendiente: expect.any(String) })
      expect(a.tipo === 'entrega' && a.cuerpo.evidenciaUrl).toBeFalsy()
      await cerrarListo()
      await userEvent.press(await screen.findByLabelText('Ver las acciones esperando señal'))
      expect(within(await screen.findByLabelText('Acciones esperando señal')).getByText(/Foto pendiente de subir/)).toBeTruthy()
    })

    it('without any photo it still says "Falta la foto del remito" and does not close', async () => {
      await sinCobroAlCierre(true)
      expect(screen.getByText('Falta la foto del remito')).toBeTruthy()
      expect(reportes()).toEqual([])
    })

    it('online the photo is uploaded at once and the delivery goes straight out with its URL (unchanged)', async () => {
      mockPost.mockResolvedValue({ paradaId: 'p1', repetida: false })
      conSubidaDeFotos(mockPost)
      await sinCobroAlCierre(false)
      await fotoDelRemito()
      expect(screen.queryByText(/Foto pendiente de subir/)).toBeNull()
      await confirmarEntrega()
      await screen.findByLabelText('Entrega lista')
      expect(mockPost.mock.calls.map(([u]) => u)).toEqual([SUBIR, ENTREGAR])
      expect(llamadasA(ENTREGAR)[0][1]).toMatchObject({ evidenciaUrl: REMITO_URL })
      expect(reportes()).toEqual([])
    })

    it('online but the upload gets no answer: the photo stays on the phone and the delivery is queued', async () => {
      mockPost.mockRejectedValueOnce(new TypeError('Network request failed'))
      await sinCobroAlCierre(false)
      await fotoDelRemito()
      expect(screen.getByText(/Foto pendiente de subir/)).toBeTruthy()
      await confirmarEntrega()
      await screen.findByLabelText('Entrega lista')
      expect(llamadasA(ENTREGAR)).toHaveLength(0)
      expect(reportes()).toEqual([expect.objectContaining({ paradaId: 'p1', fotoRemitoPendiente: expect.any(String) })])
    })
  })
})

describe('Consola del chofer: sin señal y sin nada guardado', () => {
  const AVISO = 'Sin conexión. Revisá tu red e intentá de nuevo.'

  it('no dice que no hay viaje: dice que no lo pudo traer, y lo carga solo cuando vuelve la señal', async () => {
    useHojaRutaGuardada.setState({ hoja: null, guardadaEl: null } as never)
    useAuthStore.setState({
      user: { id: 'u1', username: 'c', nombre: 'Carlos', apellido: 'C', roles: [], permissions: [{ module: 'MOD_VIAJES', canRead: true }] },
    } as never)
    mockGet.mockImplementation((url: string) =>
      url.endsWith('/hojas-ruta/h1') ? Promise.resolve(HOJA)
        : url.includes('hojas-ruta?') ? Promise.resolve([{ id: 'h1' }])
        : Promise.reject(new Error(`sin respuesta: ${url}`)),
    )
    act(() => onlineManager.setOnline(false))
    render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><ConsolaChoferScreen /></QueryClientProvider>)
    expect(await screen.findByText('No pudimos traer tu viaje')).toBeTruthy()
    expect(screen.queryByText('Hoy no tenés viaje')).toBeNull()
    expect(screen.getByText('Probar de nuevo')).toBeTruthy()
    await act(async () => { onlineManager.setOnline(true) })
    expect(await screen.findByLabelText('¡Llegué!')).toBeTruthy()
  })

  /** La app se reabre sin señal: el viaje sale de la copia guardada y los medios nunca se bajaron. */
  async function abrirDeLaCopiaSinSenal() {
    useAuthStore.setState({
      user: { id: 'u1', username: 'c', nombre: 'Carlos', apellido: 'C', roles: [], permissions: [{ module: 'MOD_VIAJES', canRead: true, canUpdate: true }] },
    } as never)
    useLogisticaStore.getState().setActiveTripId('h1')
    useHojaRutaGuardada.setState({ hoja: HOJA as never, guardadaEl: diaArgentina(Date.now()) })
    mockGet.mockImplementation((url: string) => Promise.reject(new Error(`sin respuesta: ${url}`)))
    act(() => onlineManager.setOnline(false))
    render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><ConsolaChoferScreen /></QueryClientProvider>)
  }
  const pidioMedios = () => mockGet.mock.calls.some(([u]) => String(u).endsWith('/medios-cobro'))

  it('con el viaje abierto los medios de cobro se bajan antes de que haga falta', async () => {
    await pintar(HOJA, false)
    await waitFor(() => expect(pidioMedios()).toBe(true))
  })

  it('quien solo mira la hoja de otro no los baja', async () => {
    useLogisticaStore.getState().setActiveTripId('h1')
    await pintarAjena()
    expect(pidioMedios()).toBe(false)
  })

  it('con los medios ya bajados, sin señal se ofrecen los tres', async () => {
    await pintar(HOJA, true, [...MEDIOS, { id: 'm-tr', nombre: 'Transferencia', tipo: 'Transferencia' }, { id: 'm-ch', nombre: 'Cheque', tipo: 'Cheque' }])
    await abrirEntrega()
    for (const medio of ['Efectivo', 'Transferencia', 'Cheque']) expect(screen.getByLabelText(medio)).toBeTruthy()
  })

  it('el cobro sin medios guardados dice la causa junto a "No paga"', async () => {
    await abrirDeLaCopiaSinSenal()
    await abrirEntrega()
    expect(await screen.findByText('Sin conexión. Los medios de cobro van a aparecer cuando vuelva la señal.')).toBeTruthy()
    expect(screen.getByText('No paga')).toBeTruthy()
  })

  it('mientras los medios cargan lo dice y no deja solo "No paga"', async () => {
    await pintar(HOJA, false, new Promise(() => {}))
    await abrirEntrega()
    expect(await screen.findByLabelText('Cargando los medios de cobro')).toBeTruthy()
    expect(screen.queryByText('No paga')).toBeNull()
  })

  it('la devolución sin productos guardados dice la causa', async () => {
    await abrirDeLaCopiaSinSenal()
    await abrirEntrega(true)
    await userEvent.press(screen.getByLabelText('Sí'))
    expect(await screen.findByText(AVISO)).toBeTruthy()
  })
})
