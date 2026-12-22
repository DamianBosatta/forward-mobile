import React from 'react'
import { BackHandler, Text, TextInput } from 'react-native'
import { act, fireEvent, render, screen } from '@testing-library/react-native'
import { conTema, TEMAS } from '@/core/ui/fw/__testing__/tema'
import { useAuthStore } from '@/features/auth/store/auth.store'
import { BotonCerrarJornada, ExigeJornada, FranjaJornada, HojaIniciarJornada, JornadaAlPie, JornadaEnInicio, exigirJornada } from '..'
import { cambiarJornada, leerJornada, type EstadoJornada } from '../lib/estadoJornada'
import { useUiJornada } from '../lib/uiJornada'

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
  useAuthStore.setState({ user: { id: U, nombre: 'Ana', roles: [], permissions: [] }, isAuthenticated: true } as never)
  useUiJornada.getState().limpiar()
  cambiarJornada(U, () => ({ ...leerJornada('nadie'), requiere: true }))
})
afterEach(() => { conTema('light'); jest.useRealTimers() })

describe.each(cada)('pantallas de la jornada (%s, %s)', (tema, _equipo, ancho) => {
  beforeEach(() => { conTema(tema); mockAncho = ancho })

  it('S1: sin jornada, el inicio la pide y dice qué se guarda y hasta cuándo', async () => {
    render(<Inicio />)
    expect(screen.getByText('Hola, Ana')).toBeTruthy()
    expect(screen.getByText('Mientras la jornada esté abierta se guarda tu ubicación, hasta que la cierres o hasta las 21:00.')).toBeTruthy()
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

  it('la pantalla de vender pide la jornada antes de mostrarse; al iniciarla se abre', async () => {
    render(<ExigeJornada><Text>VENTA</Text></ExigeJornada>)
    expect(screen.queryByText('VENTA')).toBeNull()
    fireEvent.press(boton('Ahora no'))
    expect(mockBack).toHaveBeenCalled()
    await act(async () => { fireEvent.press(boton('Iniciar jornada')); await jest.advanceTimersByTimeAsync(0) })
    expect(screen.getByText('VENTA')).toBeTruthy()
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

  it('editar una venta que ya existe no pide jornada', () => {
    render(<ExigeJornada exige={false}><Text>EDITAR</Text></ExigeJornada>)
    expect(screen.getByText('EDITAR')).toBeTruthy()
  })
})

it('S6: ningún texto dice que se lo mira, ni que no', () => {
  const fuente = JSON.stringify(require('../textos').TEXTOS, (_, v) => (typeof v === 'function' ? String(v) : v))
  expect(fuente).not.toMatch(/vivo|tiempo real|te (ven|miran|siguen)|nadie|encargad|gerente|supervis|minutos/i)
})
