import React from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native'
import { fireGestureHandler, getByGestureTestId } from 'react-native-gesture-handler/jest-utils'
import { GestureHandlerRootView, State } from 'react-native-gesture-handler'
import { CalendarioScreen } from '../CalendarioScreen'
import { useAuthStore } from '@/features/auth/store/auth.store'
import { useThemeStore } from '@/libs/theme'

const mockGet = jest.fn()
const mockPost = jest.fn()
const mockViajes = jest.fn()
const mockSize = { width: 390, isTablet: false, isTabletLandscape: false }
jest.mock('expo-router', () => ({ useRouter: () => ({ push: jest.fn() }) }))
jest.mock('@/libs/useResponsive', () => ({ useResponsive: () => mockSize }))
// La lista empieza arriba de todo y mide 800: así la posición del dedo es la posición dentro de la semana.
let mockArriba = 0
jest.mock('../medir', () => ({ medir: (_ref: unknown, listo: (y: number, alto: number) => void) => listo(mockArriba, 800) }))
jest.mock('@/core/api/client', () => ({
  API_URL: 'http://api.test',
  ApiError: jest.requireActual('@/core/api/client').ApiError,
  api: {
    get: (url: string) => mockGet(url),
    post: (url: string, body?: unknown) => mockPost(url, body),
    put: jest.fn(),
    delete: jest.fn(),
  },
}))
jest.mock('expo-router/react-navigation', () => ({
  useNavigation: () => ({ dispatch: jest.fn() }),
  DrawerActions: { openDrawer: jest.fn() },
  useFocusEffect: (cb: () => void) => require('react').useEffect(cb, []),
}))

const ID = '11111111-1111-1111-1111-111111111111'
const CLAVE = `evento:${ID}:2026-10-09`
const EVENTO = {
  clave: CLAVE, origenId: ID, origen: 'Manual', tipo: 'Manual', estado: 'Pendiente',
  esFinanciero: false, fecha: '2026-10-09', fechaOriginal: '2026-10-09', hora: '10:00:00', titulo: 'Llamar a la imprenta',
  puedeMover: true,
}
const ROTULO = 'Llamar a la imprenta, Pendiente'
const RUTA = `/api/v1/Calendario/eventos/${ID}/reprogramar`
const HOY = 350
const PASADO = 150
const MANANA = 450

let eventos: unknown[] = []

async function pintar() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  render(<GestureHandlerRootView><QueryClientProvider client={qc}><CalendarioScreen onVerViajes={mockViajes} /></QueryClientProvider></GestureHandlerRootView>)
  await screen.findByLabelText(ROTULO)
  for (const [fecha, y] of [['2026-10-07', 100], ['2026-10-09', 300], ['2026-10-10', 400]] as const) {
    fireEvent(screen.getByTestId(`dia-${fecha}`), 'layout', { nativeEvent: { layout: { x: 0, y, width: 300, height: 100 } } })
  }
}
const gesto = () => getByGestureTestId(`arrastre-${CLAVE}`)
function arrastrarHasta(absoluteY: number) {
  act(() => {
    fireGestureHandler(gesto(), [
      { state: State.BEGAN, absoluteY: HOY },
      { state: State.ACTIVE, absoluteY: HOY },
      { absoluteY },
      { state: State.END, absoluteY },
    ])
  })
}
type Mando = { handlers: { onStart?: (e: never) => void; onUpdate?: (e: never) => void }; config: { activateAfterLongPress?: number } }

beforeEach(() => {
  jest.clearAllMocks()
  mockArriba = 0
  Object.assign(mockSize, { width: 390, isTablet: false, isTabletLandscape: false })
  useThemeStore.setState({ mode: 'light' })
  useAuthStore.setState({ user: { id: 'u1', username: 'g', roles: ['Empleado'], permissions: [{ module: 'MOD_VIAJES', canRead: true }] } as never })
  // Viernes 9 de octubre de 2026, mediodía en Argentina.
  jest.spyOn(Date, 'now').mockReturnValue(Date.parse('2026-10-09T15:00:00Z'))
  eventos = [EVENTO]
  mockGet.mockImplementation((url: string) => Promise.resolve(url.startsWith('/api/v1/Calendario/eventos/')
    ? { id: ID, tipo: 'Manual', titulo: 'Llamar a la imprenta', fechaInicio: '2026-10-09', hora: '10:00', recurrencia: null, avisarDiasAntes: 1, visibilidad: 'Personal', ocurrencias: [], puedeReprogramar: true }
    : eventos))
  mockPost.mockResolvedValue({ id: ID, deshacer: 'vale-1' })
})
afterEach(() => jest.restoreAllMocks())

describe.each(['light', 'dark'] as const)('Arrastrar en la semana (tema %s)', (modo) => {
  beforeEach(() => useThemeStore.setState({ mode: modo }))

  it('soltar en otro día abre la hoja con la hora cargada, sin motivo, y "Mover" la manda', async () => {
    await pintar()
    arrastrarHasta(MANANA)

    expect(await screen.findByText('Mover «Llamar a la imprenta»')).toBeOnTheScreen()
    expect(screen.getByLabelText('Hora').props.value).toBe('10:00')
    expect(screen.queryByLabelText('Motivo (opcional)')).toBeNull()
    expect(mockPost).not.toHaveBeenCalled()
    fireEvent.press(screen.getByRole('button', { name: 'Mover' }))

    await waitFor(() => expect(mockPost).toHaveBeenCalledWith(RUTA, { fecha: '2026-10-10', hora: '10:00', fechaOriginal: '2026-10-09' }))
    expect(await screen.findByText('Quedó para el sáb 10/10 a las 10:00.')).toBeOnTheScreen()
  })
})

describe('Arrastrar en la semana', () => {
  it('se levanta manteniendo apretado medio segundo', async () => {
    await pintar()
    expect((gesto() as unknown as Mando).config.activateAfterLongPress).toBe(500)
  })

  it.each([['un día pasado', PASADO], ['el mismo día', HOY]])('soltar en %s no hace nada', async (_nombre, y) => {
    await pintar()
    arrastrarHasta(y)

    expect(screen.queryByText('Mover «Llamar a la imprenta»')).toBeNull()
    expect(mockPost).not.toHaveBeenCalled()
  })

  it('mientras está levantada la lista no se desplaza con el dedo, y sobre un día pasado lo dice', async () => {
    await pintar()
    const mando = gesto() as unknown as Mando
    act(() => mando.handlers.onStart!({ absoluteY: HOY } as never))
    expect(screen.getByTestId('calendario').props.scrollEnabled).toBe(false)
    expect(screen.queryByText('Día pasado')).toBeNull()
    act(() => mando.handlers.onUpdate!({ absoluteY: PASADO } as never))

    expect(screen.getByText('Día pasado')).toBeOnTheScreen()
  })

  it('con la barra de arriba, los filtros y la lista corrida, cae en el día que está bajo el dedo', async () => {
    mockArriba = 105
    await pintar()
    fireEvent(screen.getByTestId('semana-del-calendario'), 'layout', { nativeEvent: { layout: { x: 0, y: 184, width: 300, height: 900 } } })
    fireEvent.scroll(screen.getByTestId('calendario'), { nativeEvent: { contentOffset: { x: 0, y: 50 } } })
    // Relleno de la lista 16 + filtros 184 + mitad del sábado 450, menos lo corrido 50, más la barra 105.
    arrastrarHasta(705)
    fireEvent.press(await screen.findByRole('button', { name: 'Mover' }))

    await waitFor(() => expect(mockPost.mock.calls[0][1]).toMatchObject({ fecha: '2026-10-10' }))
  })

  it('tocar sigue abriendo el detalle', async () => {
    await pintar()
    fireEvent.press(screen.getByLabelText(ROTULO))

    expect(await screen.findByText('Guardar cambios')).toBeOnTheScreen()
  })

  it('el lector de pantalla abre "Reprogramar"', async () => {
    await pintar()
    fireEvent(screen.getByLabelText(ROTULO), 'accessibilityAction', { nativeEvent: { actionName: 'reprogramar' } })

    expect(await screen.findByLabelText('Motivo (opcional)')).toBeOnTheScreen()
  })

  it('la que está en un viaje no se levanta, dice por qué y lleva al viaje', async () => {
    eventos = [{ ...EVENTO, puedeMover: false, motivoNoSeMueve: 'EnViaje', viaje: { hojaDeRutaId: 'h1', codigo: 'HR-0142' } }]
    await pintar()
    expect(() => gesto()).toThrow()
    fireEvent(screen.getByLabelText(ROTULO), 'longPress')

    expect(screen.getByText('Esta tarea está cargada en un viaje. Sacala del viaje antes de reprogramarla.')).toBeOnTheScreen()
    fireEvent.press(screen.getByRole('button', { name: 'Ver el viaje' }))
    expect(mockViajes).toHaveBeenCalled()
  })

  it('después de cambiar de semana suelta en un día de la semana que se ve', async () => {
    eventos = [EVENTO, { ...EVENTO, clave: 'otra', fecha: '2026-10-16', fechaOriginal: '2026-10-16', titulo: 'La otra semana' }]
    await pintar()
    fireEvent.press(screen.getByLabelText('Siguiente'))
    await screen.findByLabelText('La otra semana, Pendiente')
    for (const [fecha, y] of [['2026-10-16', 300], ['2026-10-17', 400]] as const) {
      fireEvent(screen.getByTestId(`dia-${fecha}`), 'layout', { nativeEvent: { layout: { x: 0, y, width: 300, height: 100 } } })
    }
    act(() => {
      fireGestureHandler(getByGestureTestId('arrastre-otra'), [
        { state: State.BEGAN, absoluteY: HOY },
        { state: State.ACTIVE, absoluteY: HOY },
        { absoluteY: MANANA },
        { state: State.END, absoluteY: MANANA },
      ])
    })
    fireEvent.press(await screen.findByRole('button', { name: 'Mover' }))

    await waitFor(() => expect(mockPost.mock.calls[0][1]).toMatchObject({ fecha: '2026-10-17', fechaOriginal: '2026-10-16' }))
  })

  it('después de ir al viaje desde "Reprogramar", tocar vuelve a abrir el detalle', async () => {
    const { ApiError } = jest.requireActual('@/core/api/client')
    mockPost.mockRejectedValue(new ApiError(409, 'Está en un viaje.', undefined, 'TareaEnUnViaje', { hojaDeRutaId: 'h1', codigo: 'HR-0142' }))
    await pintar()
    fireEvent(screen.getByLabelText(ROTULO), 'accessibilityAction', { nativeEvent: { actionName: 'reprogramar' } })
    fireEvent.press(await screen.findByRole('button', { name: 'Reprogramar' }))
    fireEvent.press(await screen.findByRole('button', { name: 'Ver el viaje' }))
    fireEvent.press(screen.getByLabelText(ROTULO))

    expect(await screen.findByText('Guardar cambios')).toBeOnTheScreen()
    expect(screen.queryByLabelText('Motivo (opcional)')).toBeNull()
  })

  it('en tablet también se arrastra', async () => {
    Object.assign(mockSize, { width: 800, isTablet: true })
    await pintar()
    arrastrarHasta(MANANA)

    expect(await screen.findByText('Mover «Llamar a la imprenta»')).toBeOnTheScreen()
  })
})
