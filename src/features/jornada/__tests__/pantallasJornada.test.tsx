import React from 'react'
import { AppState, BackHandler, Text, TextInput } from 'react-native'
import * as Location from 'expo-location'
import { act, fireEvent, render, screen } from '@testing-library/react-native'
import { instalarRed } from '@/core/api/__testing__/pantallaApagada'
import { conTema, TEMAS } from '@/core/ui/fw/__testing__/tema'
import { api } from '@/core/api/client'
import { logger } from '@/core/utils/logger'
import { storage } from '@/core/utils/storage'
import { useAuthStore } from '@/core/auth/store/auth.store'
import { useRegistroGps } from '@/features/logistica/gps/useRegistroGps'
import { BotonCerrarJornada, ExigeJornada, FranjaJornada, HojaIniciarJornada, JornadaAlPie, JornadaEnInicio, exigirJornada } from '..'
import { jornadasApi } from '../contrato'
import { useEnvioJornada } from '../hooks/useEnvioJornada'
import { cambiarJornada, leerJornada, type EstadoJornada } from '../lib/estadoJornada'
import { useUiJornada } from '../lib/uiJornada'

let mockConSenal = true
jest.mock('@/core/utils/useNetworkStatus', () => ({ useNetworkStatus: () => ({ isConnected: mockConSenal }) }))
let mockAncho = 390
jest.mock('@/libs/useResponsive', () => ({
  useResponsive: () => ({ width: mockAncho, height: 800, isTablet: mockAncho >= 600, isTabletLandscape: mockAncho >= 900, scale: (n: number) => n }),
}))
let mockEnfocada = true
jest.mock('expo-router/react-navigation', () => ({
  useIsFocused: () => mockEnfocada,
  useFocusEffect: () => {},
  useNavigation: () => ({ dispatch: jest.fn() }),
  DrawerActions: { openDrawer: jest.fn() },
}))
const mockBack = jest.fn()
const mockReplace = jest.fn()
let mockPuedeVolver = true
jest.mock('expo-router', () => ({
  useRouter: () => ({ back: mockBack, replace: mockReplace, canGoBack: () => mockPuedeVolver, push: jest.fn() }),
  useNavigation: () => ({ dispatch: jest.fn() }),
}))
jest.mock('expo-location', () => ({
  Accuracy: { Balanced: 3 },
  getForegroundPermissionsAsync: jest.fn(async () => ({ granted: true, canAskAgain: true })),
  requestForegroundPermissionsAsync: jest.fn(async () => ({ granted: true, canAskAgain: true })),
  startLocationUpdatesAsync: jest.fn(async () => {}),
  stopLocationUpdatesAsync: jest.fn(async () => {}),
  hasStartedLocationUpdatesAsync: jest.fn(async () => false),
  hasServicesEnabledAsync: jest.fn(async () => true),
}))
jest.mock('expo-notifications', () => ({
  requestPermissionsAsync: jest.fn(async () => ({})),
  cancelScheduledNotificationAsync: jest.fn(async () => {}),
}))
jest.mock('expo-task-manager', () => ({ defineTask: jest.fn() }))

const U = 'vendedor-1'
// Lunes 21/12/2026 08:04 en Argentina.
const LAS_0804 = Date.parse('2026-12-21T11:04:00Z')
const ABIERTA = { id: 'j1', iniciadaEn: '2026-12-21T11:04:00.000Z', cierreAutomaticoEl: '2026-12-22T00:00:00.000Z', conUbicacion: true }
const guardar = (cambio: Partial<EstadoJornada>) => act(() => { cambiarJornada(U, (e) => ({ ...e, ...cambio })) })
const UBICACION = 'Mientras la jornada esté abierta se guarda tu ubicación, también con la app cerrada o la pantalla apagada, hasta que la cierres o hasta las 21:00.'
const NO_OBLIGATORIA = /La ubicación no es obligatoria: si no la activás, trabajás igual\./
/** Each fact is said once on the screen, and no recording interval is promised. */
const explicaUnaVez = (requisito = 1) => {
  expect(screen.getAllByText(/también con la app cerrada o la pantalla apagada/)).toHaveLength(1)
  expect(screen.queryAllByText(/Para vender y cobrar tenés que iniciar/)).toHaveLength(requisito)
  expect(screen.queryByText(/\d+\s*(minutos?|segundos?|min\b|seg\b)/)).toBeNull()
}
const boton = (name: string) => screen.getByRole('button', { name })
const sinBoton = (name: string) => expect(screen.queryByRole('button', { name })).toBeNull()
const Inicio = () => <JornadaEnInicio><Text>MI_DIA</Text><FranjaJornada /><BotonCerrarJornada /></JornadaEnInicio>
const cada = TEMAS.flatMap((tema) => ([['teléfono', 390], ['tablet', 1024]] as const).map(([equipo, ancho]) => [tema, equipo, ancho] as const))

beforeEach(() => {
  jest.useFakeTimers({ now: LAS_0804 })
  mockAncho = 390
  mockEnfocada = true
  mockPuedeVolver = true
  mockBack.mockClear()
  mockReplace.mockClear()
  useAuthStore.setState({ user: { id: U, nombre: 'Ana', roles: [], permissions: [{ module: 'MOD_VENTAS', canRead: true, canCreate: true }] }, isAuthenticated: true } as never)
  useUiJornada.getState().limpiar()
  cambiarJornada(U, () => ({ ...leerJornada('nadie'), requiere: true }))
})
afterEach(() => { conTema('light'); jest.useRealTimers() })

describe.each(cada)('pantallas de la jornada (%s, %s)', (tema, _equipo, ancho) => {
  beforeEach(() => { conTema(tema); mockAncho = ancho })

  it('S1: sin jornada, el inicio la pide y dice qué se guarda y hasta cuándo', async () => {
    render(<Inicio />)
    expect(screen.getByText('Hola, Ana')).toBeTruthy()
    expect(screen.getByText(UBICACION)).toBeTruthy()
    expect(screen.getByText('Para vender y cobrar tenés que iniciar la jornada. La ubicación no es obligatoria: si no la activás, trabajás igual.')).toBeTruthy()
    expect(screen.queryByText('MI_DIA')).toBeNull()
    await act(async () => { fireEvent.press(boton('Iniciar jornada')); await jest.advanceTimersByTimeAsync(0) })
    expect(screen.getByText('MI_DIA')).toBeTruthy()
    expect(screen.getByText('Jornada en curso')).toBeTruthy()
    expect(screen.getByText(/Desde las 08:04\. Se guarda el recorrido\./)).toBeTruthy()
  })

  it('S1: "Ahora no, solo consultar" deja ver el inicio y sigue ofreciendo iniciarla', () => {
    render(<Inicio />)
    fireEvent.press(boton('Ahora no, solo consultar'))
    expect(screen.getByText('MI_DIA')).toBeTruthy()
    expect(boton('Iniciar jornada')).toBeTruthy()
    sinBoton('Cerrar jornada')
  })

  it('S1: "Cerrar jornada" pregunta; "Seguir trabajando" no cierra y confirmar muestra el resumen con sus totales', async () => {
    guardar({ jornada: ABIERTA })
    render(<Inicio />)
    fireEvent.press(screen.getByTestId('cerrar-jornada'))
    expect(screen.getByText('¿Cerrás la jornada?')).toBeTruthy()
    fireEvent.press(boton('Seguir trabajando'))
    expect(leerJornada(U).jornada).not.toBeNull()
    jest.setSystemTime(Date.parse('2026-12-21T20:32:00Z'))
    fireEvent.press(screen.getByTestId('cerrar-jornada'))
    await act(async () => { fireEvent.press(screen.getByTestId('confirmar-cerrar-jornada')); await jest.advanceTimersByTimeAsync(0) })
    expect(screen.getByText('Jornada cerrada')).toBeTruthy()
    expect(screen.getByLabelText('Inicio: 08:04')).toBeTruthy()
    expect(screen.getByLabelText('Fin: 17:32')).toBeTruthy()
    expect(screen.getByLabelText(/^Duración: 9 h 28/)).toBeTruthy()
    expect(screen.getByText('Los totales de ventas y cobros aparecen cuando vuelva la señal.')).toBeTruthy()
    guardar({ cierre: { ...leerJornada(U).cierre!, resumen: { cantidadVentas: 6, totalVentas: 1200, cantidadCobros: 4, totalCobros: 800 } } })
    expect(screen.getByLabelText(/^Ventas \(6\): \$\s?1\.200/)).toBeTruthy()
    expect(screen.getByLabelText(/^Cobros \(4\): \$\s?800/)).toBeTruthy()
    fireEvent.press(boton('Listo'))
    expect(screen.getByText('MI_DIA')).toBeTruthy()
  })

  it('S3: el cierre automático se avisa una vez, con su hora', () => {
    guardar({ avisoCierre: { jornadaId: 'j0', hora: '21:00' } })
    render(<Inicio />)
    expect(screen.getByText('Tu jornada se cerró sola a las 21:00. Acordate de cerrarla al terminar.')).toBeTruthy()
    fireEvent.press(boton('Entendido'))
    expect(screen.queryByText(/se cerró sola/)).toBeNull()
    expect(boton('Iniciar jornada')).toBeTruthy()
  })

  it('sin permiso de ubicación lo avisa, ofrece activarla y deja cerrar', () => {
    guardar({ jornada: { ...ABIERTA, conUbicacion: false } })
    render(<Inicio />)
    expect(screen.getByText(/^Jornada sin ubicación/)).toBeTruthy()
    expect(screen.getByText(/No diste permiso\. Podés vender y cobrar igual\./)).toBeTruthy()
    expect(boton('Activar ubicación')).toBeTruthy()
    expect(screen.getByTestId('cerrar-jornada')).toBeTruthy()
  })

  it('con el GPS fallando lo avisa, ofrece revisarla y deja cerrar', () => {
    guardar({ jornada: ABIERTA })
    act(() => useUiJornada.getState().anotarFallaGps(true))
    render(<Inicio />)
    expect(screen.getByText(/^No pudimos guardar tu ubicación/)).toBeTruthy()
    expect(boton('Revisar ubicación')).toBeTruthy()
    expect(screen.getByTestId('cerrar-jornada')).toBeTruthy()
  })

  it('la pantalla de cobrar pide la jornada antes de mostrarse; al iniciarla se abre', async () => {
    render(<ExigeJornada><Text>VENTA</Text></ExigeJornada>)
    expect(screen.queryByText('VENTA')).toBeNull()
    fireEvent.press(boton('Ahora no'))
    expect(mockBack).toHaveBeenCalled()
    await act(async () => { fireEvent.press(boton('Iniciar jornada')); await jest.advanceTimersByTimeAsync(0) })
    expect(screen.getByText('VENTA')).toBeTruthy()
  })

  it('the full screen start says it is also recorded with the app closed or the screen off', () => {
    render(<Inicio />)
    expect(screen.getByText(UBICACION)).toBeTruthy()
    explicaUnaVez()
  })

  it('the screen that blocks collecting explains the location before its button', () => {
    render(<ExigeJornada><Text>VENTA</Text></ExigeJornada>)
    expect(screen.getByText(UBICACION)).toBeTruthy()
    expect(screen.getByText(NO_OBLIGATORIA)).toBeTruthy()
    explicaUnaVez()
  })

  it('the sheet that blocks confirming explains the location before its button', () => {
    render(<HojaIniciarJornada />)
    act(() => { exigirJornada() })
    expect(screen.getByText(UBICACION)).toBeTruthy()
    expect(screen.getByText(NO_OBLIGATORIA)).toBeTruthy()
    explicaUnaVez()
  })

  it('the home strip explains the location before "Iniciar jornada"', () => {
    render(<FranjaJornada />)
    expect(screen.getByText(NO_OBLIGATORIA).props.children).toContain(UBICACION)
    expect(boton('Iniciar jornada')).toBeTruthy()
    explicaUnaVez()
  })

  it('"Activar ubicación" explains what the permission is for, without repeating that selling works anyway', () => {
    // The hour comes from the open workday, which the server may set, not from the phone's default.
    guardar({ jornada: { ...ABIERTA, conUbicacion: false, cierreAutomaticoEl: '2026-12-21T23:00:00.000Z' } })
    render(<FranjaJornada />)
    expect(screen.getByText('Si la activás, mientras la jornada esté abierta se guarda tu ubicación, también con la app cerrada o la pantalla apagada, hasta que la cierres o hasta las 20:00.')).toBeTruthy()
    expect(screen.queryByText(NO_OBLIGATORIA)).toBeNull()
    expect(boton('Activar ubicación')).toBeTruthy()
    explicaUnaVez(0)
  })

  it('la hoja que frena al confirmar inicia la jornada y se cierra', async () => {
    render(<HojaIniciarJornada />)
    expect(screen.queryByText('Iniciá la jornada')).toBeNull()
    act(() => { expect(exigirJornada()).toBe(false) })
    expect(screen.getByText('Para vender y cobrar tenés que iniciar la jornada.')).toBeTruthy()
    await act(async () => { fireEvent.press(boton('Iniciar jornada')); await jest.advanceTimersByTimeAsync(0) })
    expect(useUiJornada.getState().hojaVisible).toBe(false)
    expect(exigirJornada()).toBe(true)
  })
})

describe('quien no usa jornada (el servidor contesta requiereJornada false, 403, o no se pudo leer)', () => {
  beforeEach(() => cambiarJornada(U, () => leerJornada('nadie')))

  it('no ve pantalla, franja, botón ni bloqueo', () => {
    render(<><Inicio /><JornadaAlPie /><ExigeJornada><Text>VENTA</Text></ExigeJornada></>)
    expect(screen.getByText('MI_DIA')).toBeTruthy()
    expect(screen.getByText('VENTA')).toBeTruthy()
    expect(screen.queryByText(/jornada/i)).toBeNull()
    expect(screen.queryByTestId('jornada-al-pie')).toBeNull()
    expect(exigirJornada()).toBe(true)
  })
})

describe('lo que está a medias no se pierde', () => {
  const Venta = () => { const [t, setT] = React.useState(''); return <TextInput testID="campo" value={t} onChangeText={setT} /> }
  const pantalla = () => <ExigeJornada><Venta /></ExigeJornada>
  const oculto = { includeHiddenElements: true }

  it('si la jornada se cierra con la venta abierta no se tapa; al volver a entrar la pide y conserva lo cargado', () => {
    guardar({ jornada: ABIERTA })
    const { rerender } = render(pantalla())
    fireEvent.changeText(screen.getByTestId('campo'), 'diez cajas')
    guardar({ jornada: null })
    expect(screen.getByTestId('campo').props.value).toBe('diez cajas')
    expect(screen.queryByTestId('jornada-exigida')).toBeNull()

    mockEnfocada = false
    rerender(pantalla())
    mockEnfocada = true
    rerender(pantalla())
    expect(screen.getByTestId('jornada-exigida')).toBeTruthy()
    expect(screen.getByTestId('campo', oculto).props.value).toBe('diez cajas')

    guardar({ jornada: ABIERTA })
    expect(screen.queryByTestId('jornada-exigida')).toBeNull()
    expect(screen.getByTestId('campo').props.value).toBe('diez cajas')
  })

  it('tapada, el atrás de Android sale de la pantalla; sin historial va al inicio', () => {
    const quitar = jest.fn()
    const alta = jest.spyOn(BackHandler, 'addEventListener').mockReturnValue({ remove: quitar } as never)
    mockPuedeVolver = false
    render(pantalla())
    const atras = alta.mock.calls.at(-1)![1] as () => boolean
    act(() => { expect(atras()).toBe(true) })
    expect(mockReplace).toHaveBeenCalledWith('/(tabs)')
    guardar({ jornada: ABIERTA })
    expect(quitar).toHaveBeenCalled()
    alta.mockRestore()
  })
})

describe('el inicio queda montado detrás de las pantallas de la jornada', () => {
  const EntregaAMedias = () => { const [t, setT] = React.useState(''); return <TextInput testID="recibio" value={t} onChangeText={setT} /> }
  /** Lo que hace la consola del chofer al abrirse con un viaje en curso. */
  const Consola = () => { useRegistroGps('viaje-1', U, true); return <Text>CONSOLA</Text> }
  const cargado = () => screen.getByTestId('recibio', { includeHiddenElements: true }).props.value

  it('una entrega a medio cargar no se pierde con el aviso de las 21:00 ni con el pedido del día siguiente', () => {
    guardar({ jornada: ABIERTA })
    render(<JornadaEnInicio><EntregaAMedias /></JornadaEnInicio>)
    fireEvent.changeText(screen.getByTestId('recibio'), 'Persona de prueba')
    act(() => {
      jest.setSystemTime(Date.parse('2026-12-22T00:00:30Z'))
      useUiJornada.getState().avanzarHora()
      cambiarJornada(U, (e) => e)
    })
    expect(screen.queryByTestId('recibio')).toBeNull()
    fireEvent.press(boton('Entendido'))
    expect(screen.getByTestId('jornada-inicio')).toBeTruthy()
    fireEvent.press(boton('Ahora no, solo consultar'))
    expect(screen.getByTestId('recibio').props.value).toBe('Persona de prueba')
    act(() => { jest.setSystemTime(Date.parse('2026-12-22T11:00:00Z')); useUiJornada.getState().avanzarHora() })
    expect(screen.getByTestId('jornada-inicio')).toBeTruthy()
    expect(cargado()).toBe('Persona de prueba')
  })

  it('tampoco cuando el servidor avisa por primera vez que hace falta la jornada', () => {
    guardar({ requiere: false })
    render(<JornadaEnInicio><EntregaAMedias /></JornadaEnInicio>)
    fireEvent.changeText(screen.getByTestId('recibio'), 'Persona de prueba')
    guardar({ requiere: true })
    expect(screen.getByTestId('jornada-inicio')).toBeTruthy()
    expect(cargado()).toBe('Persona de prueba')
  })

  it.each([['con una pantalla de la jornada delante', true], ['sin ella', false]])('al reabrir la app con un viaje en curso, %s, rearma el GPS del viaje', async (_n, requiere) => {
    guardar({ requiere })
    storage.set('gps-viaje:activo', JSON.stringify({ hojaDeRutaId: 'viaje-1', usuarioId: U }))
    const arrancar = Location.startLocationUpdatesAsync as jest.Mock
    arrancar.mockClear()
    render(<JornadaEnInicio><Consola /></JornadaEnInicio>)
    await act(async () => { await jest.advanceTimersByTimeAsync(0) })
    expect(!!screen.queryByTestId('jornada-inicio')).toBe(requiere)
    expect(arrancar).toHaveBeenCalled()
    storage.remove('gps-viaje:activo')
  })

  it('si se cierra sola con la pregunta de cerrar abierta, la pregunta no reaparece en la jornada siguiente', () => {
    guardar({ jornada: ABIERTA })
    render(<Inicio />)
    fireEvent.press(screen.getByTestId('cerrar-jornada'))
    expect(screen.getByText('¿Cerrás la jornada?')).toBeTruthy()
    guardar({ jornada: null, avisoCierre: { jornadaId: 'j1', hora: '21:00' } })
    fireEvent.press(boton('Entendido'))
    guardar({ jornada: { ...ABIERTA, id: 'j2' } })
    expect(screen.getByTestId('cerrar-jornada')).toBeTruthy()
    expect(screen.queryByText('¿Cerrás la jornada?')).toBeNull()
  })

  it('después de "Listo" en el resumen de ayer, el inicio pide la jornada de hoy', () => {
    guardar({ cierre: { id: 'j0', iniciadaEn: '2026-12-20T11:00:00.000Z', cerradaEn: '2026-12-20T21:00:00.000Z', resumen: null } })
    render(<Inicio />)
    fireEvent.press(boton('Listo'))
    expect(screen.getByTestId('jornada-inicio')).toBeTruthy()
  })
})

describe('con la app abierta o en segundo plano', () => {
  const pantalla = AppState as unknown as { currentState: string }
  const Raiz = () => { useEnvioJornada(); return null }
  const pasar = (ms: number) => act(async () => { await jest.advanceTimersByTimeAsync(ms) })
  const loc = Location as jest.Mocked<typeof Location>
  let alCambiar: ((estado: string) => void)[] = []
  let andando = true
  const { fetch: fetchReal, XMLHttpRequest: xhrReal } = global

  beforeEach(() => {
    instalarRed(() => 'sinRed')
    alCambiar = []
    andando = true
    pantalla.currentState = 'active'
    jest.spyOn(AppState, 'addEventListener').mockImplementation(((_: string, cb: (s: string) => void) => {
      alCambiar.push(cb)
      return { remove: () => { alCambiar = alCambiar.filter((c) => c !== cb) } }
    }) as never)
    jest.spyOn(global, 'fetch').mockRejectedValue(new TypeError('Network request failed'))
    loc.startLocationUpdatesAsync.mockImplementation(async () => {
      if (pantalla.currentState !== 'active') throw new Error('Foreground service cannot be started when the application is in the background')
      andando = true
    })
    loc.stopLocationUpdatesAsync.mockImplementation(async () => { andando = false })
    loc.hasStartedLocationUpdatesAsync.mockImplementation(async () => andando)
  })
  afterEach(() => {
    jest.restoreAllMocks()
    Object.assign(global, { fetch: fetchReal, XMLHttpRequest: xhrReal })
    mockConSenal = true
    loc.startLocationUpdatesAsync.mockImplementation(async () => {})
    loc.stopLocationUpdatesAsync.mockImplementation(async () => {})
    loc.hasStartedLocationUpdatesAsync.mockImplementation(async () => false)
    loc.hasServicesEnabledAsync.mockImplementation(async () => true)
  })

  it.each(['active', 'background'])('vuelve la señal con la app en %s después de prender la ubicación: el GPS no se corta y se rearma', async (estado) => {
    guardar({ jornada: ABIERTA })
    loc.hasServicesEnabledAsync.mockResolvedValue(false)
    mockConSenal = false
    const r = render(<Raiz />)
    await pasar(10)
    loc.hasServicesEnabledAsync.mockResolvedValue(true)
    loc.stopLocationUpdatesAsync.mockClear()
    pantalla.currentState = estado
    mockConSenal = true
    r.rerender(<Raiz />)
    await pasar(10)
    expect(andando).toBe(true)
    expect(loc.stopLocationUpdatesAsync).toHaveBeenCalledTimes(estado === 'active' ? 1 : 0)
    pantalla.currentState = 'active'
    act(() => alCambiar.forEach((c) => c('active')))
    await pasar(10)
    expect(loc.stopLocationUpdatesAsync).toHaveBeenCalledTimes(1)
    expect(andando).toBe(true)
    r.unmount()
  })

  it('el chofer no la pide; si le dan el permiso con la app abierta, la pide', async () => {
    mockConSenal = true
    const pedidas: string[] = []
    instalarRed((r) => { pedidas.push(r.url); return 'sinRed' })
    const con = (permissions: object[]) => useAuthStore.setState((s) => ({ user: { ...s.user!, permissions } }) as never)
    con([{ module: 'MOD_LOGISTICA', canRead: true }])
    const r = render(<Raiz />)
    await pasar(10)
    act(() => alCambiar.forEach((c) => c('active')))
    await pasar(10)
    expect(pedidas).toEqual([])
    act(() => con([{ module: 'MOD_VENTAS', canRead: true }]))
    await pasar(10)
    expect(pedidas.some((u) => u.endsWith('/Jornadas/actual'))).toBe(true)
    r.unmount()
  })
})

describe('lo que queda en el log', () => {
  // La jornada no pide con `fetch` (ver `pedidoSinReloj`): se contesta igual por los dos caminos.
  const { fetch: fetchReal, XMLHttpRequest: xhrReal } = global
  const responde = (status: number) => {
    instalarRed(() => ({ status, cuerpo: {} }))
    jest.spyOn(global, 'fetch').mockImplementation(async () => new Response('{}', { status }))
  }
  afterEach(() => {
    jest.restoreAllMocks()
    Object.assign(global, { fetch: fetchReal, XMLHttpRequest: xhrReal })
  })

  it.each([400, 403, 404, 409, 429, 500, 503])('una consulta en curso que falla con %s no se registra', async (status) => {
    const logs = (['warn', 'error'] as const).map((n) => jest.spyOn(logger, n).mockImplementation(() => {}))
    responde(status)
    await expect(jornadasApi.enVivo('j1')).rejects.toMatchObject({ status })
    for (const l of logs) expect(l).not.toHaveBeenCalled()
  })

  it('las demás fallas se siguen registrando', async () => {
    const error = jest.spyOn(logger, 'error').mockImplementation(() => {})
    responde(500)
    await expect(jornadasApi.actual()).rejects.toMatchObject({ status: 500 })
    await expect(api.get('/api/v1/Productos')).rejects.toMatchObject({ status: 500 })
    expect(error).toHaveBeenCalledTimes(2)
  })
})

it('S6: ningún texto dice que se lo mira, ni que no', () => {
  const fuente = JSON.stringify(require('../textos').TEXTOS, (_, v) => (typeof v === 'function' ? String(v) : v))
  expect(fuente).not.toMatch(/vivo|tiempo real|te (ven|miran|siguen)|nadie|encargad|gerente|supervis|minutos/i)
})
