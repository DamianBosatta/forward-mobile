import React from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native'
import { CalendarioScreen } from '../CalendarioScreen'
import { useAuthStore } from '@/features/auth/store/auth.store'
import { useThemeStore } from '@/libs/theme'

const mockGet = jest.fn()
const mockPost = jest.fn()
const mockPut = jest.fn()
const mockDelete = jest.fn()
const mockSize = { width: 390, isTablet: false, isTabletLandscape: false }
jest.mock('expo-router', () => ({ useRouter: () => ({ push: jest.fn() }) }))
jest.mock('@/libs/useResponsive', () => ({ useResponsive: () => mockSize }))
jest.mock('@/core/api/client', () => ({
  API_URL: 'http://api.test',
  ApiError: jest.requireActual('@/core/api/client').ApiError,
  api: {
    get: (url: string) => mockGet(url),
    post: (url: string, body?: unknown) => mockPost(url, body),
    put: (url: string, body?: unknown) => mockPut(url, body),
    delete: (url: string) => mockDelete(url),
  },
}))
jest.mock('expo-router/react-navigation', () => ({
  useNavigation: () => ({ dispatch: jest.fn() }),
  DrawerActions: { openDrawer: jest.fn() },
  useFocusEffect: (cb: () => void) => require('react').useEffect(cb, []),
}))

const ID = '11111111-1111-1111-1111-111111111111'
const EVENTO = {
  clave: `evento:${ID}:2026-10-09`, origenId: ID, origen: 'Manual', tipo: 'Manual', estado: 'Pendiente',
  esFinanciero: false, fecha: '2026-10-09', fechaOriginal: '2026-10-09', hora: '10:00:00', titulo: 'Llamar a la imprenta',
}
const DETALLE = {
  id: ID, tipo: 'Manual', subtipo: null, titulo: 'Llamar a la imprenta', descripcion: null, fechaInicio: '2026-10-09', hora: '10:00',
  recurrencia: null, montoEstimado: null, socioComercialId: null, avisarDiasAntes: 1, visibilidad: 'Personal', ocurrencias: [],
  puedeReprogramar: true,
}
const ROTULO = 'Llamar a la imprenta, Pendiente'

let eventos: unknown[] = []
let detalle: Record<string, unknown> = DETALLE
const mockViajes = jest.fn()

function pintar() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  render(<QueryClientProvider client={qc}><CalendarioScreen onVerViajes={mockViajes} /></QueryClientProvider>)
}

beforeEach(() => {
  jest.clearAllMocks()
  Object.assign(mockSize, { width: 390, isTablet: false, isTabletLandscape: false })
  useThemeStore.setState({ mode: 'light' })
  useAuthStore.setState({ user: { id: 'u1', username: 'g', roles: ['Empleado'], permissions: [{ module: 'MOD_VIAJES', canRead: true }] } as never })
  // Viernes 9 de octubre de 2026, mediodía en Argentina.
  jest.spyOn(Date, 'now').mockReturnValue(Date.parse('2026-10-09T15:00:00Z'))
  eventos = [EVENTO]
  detalle = DETALLE
  mockGet.mockImplementation((url: string) =>
    Promise.resolve(url.startsWith('/api/v1/Calendario/eventos/') ? detalle : eventos))
  mockPost.mockResolvedValue({ id: ID, deshacer: 'vale-1' })
})
afterEach(() => {
  jest.useRealTimers()
  jest.restoreAllMocks()
})

async function abrirFormulario() {
  pintar()
  fireEvent.press(await screen.findByLabelText(ROTULO))
  fireEvent.press(await screen.findByRole('button', { name: 'Reprogramar' }))
}
const confirmar = () => fireEvent.press(screen.getByRole('button', { name: 'Reprogramar' }))
const cuerpo = (n = 0) => mockPost.mock.calls[n][1]
const RUTA = `/api/v1/Calendario/eventos/${ID}/reprogramar`

describe.each(['light', 'dark'] as const)('Reprogramar (tema %s)', (modo) => {
  beforeEach(() => useThemeStore.setState({ mode: modo }))

  it('manda la fecha nueva, la hora, el motivo y el día original', async () => {
    await abrirFormulario()
    expect(screen.getByText('Recordatorio · vie 9 de octubre, 10:00')).toBeOnTheScreen()
    fireEvent.press(screen.getByLabelText('Día siguiente'))
    fireEvent.changeText(screen.getByLabelText('Motivo (opcional)'), '  Cerrado  ')
    confirmar()

    await waitFor(() => expect(mockPost).toHaveBeenCalledWith(RUTA, {
      fecha: '2026-10-10', hora: '10:00', fechaOriginal: '2026-10-09', motivo: 'Cerrado',
    }))
    expect(await screen.findByText('Quedó para el sáb 10/10 a las 10:00.')).toBeOnTheScreen()
  })
})

describe('Reprogramar', () => {
  it.each([false, undefined])('sin puedeReprogramar (%s) no se ofrece', async (puede) => {
    detalle = { ...DETALLE, puedeReprogramar: puede }
    pintar()
    fireEvent.press(await screen.findByLabelText(ROTULO))
    await screen.findByText('Guardar cambios')

    expect(screen.queryByRole('button', { name: 'Reprogramar' })).toBeNull()
  })

  it('una tarea asignada también se reprograma', async () => {
    eventos = [{ ...EVENTO, tipoTarea: 'General', estadoTarea: 'Pendiente', asignados: [{ id: 'u1', nombre: 'Uno' }] }]
    await abrirFormulario()

    expect(screen.getByText('Tarea · vie 9 de octubre, 10:00')).toBeOnTheScreen()
  })

  it('"Quitar hora" la deja todo el día', async () => {
    await abrirFormulario()
    fireEvent.press(screen.getByRole('button', { name: 'Quitar hora' }))
    expect(screen.getByText('Todo el día')).toBeOnTheScreen()
    expect(screen.queryByRole('button', { name: 'Quitar hora' })).toBeNull()
    confirmar()

    await waitFor(() => expect(mockPost).toHaveBeenCalled())
    expect(cuerpo()).toEqual({ fecha: '2026-10-09', hora: '', fechaOriginal: '2026-10-09' })
    expect(await screen.findByText('Quedó para el vie 9/10, todo el día.')).toBeOnTheScreen()
  })

  it('no deja elegir un día pasado, y una vencida arranca en hoy', async () => {
    eventos = [{ ...EVENTO, fecha: '2026-10-07', clave: `evento:${ID}:2026-10-07`, fechaOriginal: '2026-10-07' }]
    await abrirFormulario()
    fireEvent.press(screen.getByLabelText('Día anterior'))
    confirmar()

    await waitFor(() => expect(mockPost).toHaveBeenCalled())
    expect(cuerpo()).toEqual({ fecha: '2026-10-09', hora: '10:00', fechaOriginal: '2026-10-07' })
  })

  it('si se repite avisa que se mueve solo esta vez', async () => {
    detalle = { ...DETALLE, recurrencia: { frecuencia: 'Mensual', intervalo: 1 } }
    await abrirFormulario()

    expect(await screen.findByText('Se repite todos los meses: se mueve solo esta vez.')).toBeOnTheScreen()
  })

  it('"Deshacer" vuelve al día y la hora de antes con el vale', async () => {
    await abrirFormulario()
    fireEvent.press(screen.getByLabelText('Día siguiente'))
    confirmar()
    fireEvent.press(await screen.findByRole('button', { name: 'Deshacer' }))

    await waitFor(() => expect(mockPost).toHaveBeenCalledTimes(2))
    expect(mockPost.mock.calls[1]).toEqual([RUTA, { fecha: '2026-10-09', hora: '10:00', fechaOriginal: '2026-10-09', deshacer: 'vale-1' }])
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Deshacer' })).toBeNull())
  })

  it('el aviso se va solo a los 8 segundos', async () => {
    jest.useFakeTimers({ doNotFake: ['Date'] })
    await abrirFormulario()
    confirmar()
    await screen.findByRole('button', { name: 'Deshacer' })
    act(() => { jest.advanceTimersByTime(8100) })

    expect(screen.queryByRole('button', { name: 'Deshacer' })).toBeNull()
  })

  it('sin señal no se encola: lo dice, conserva lo elegido y se puede reintentar', async () => {
    mockPost.mockRejectedValueOnce(new TypeError('Network request failed'))
    await abrirFormulario()
    fireEvent.press(screen.getByLabelText('Día siguiente'))
    confirmar()

    expect(await screen.findByText('No pudimos moverla. Revisá la conexión y probá de nuevo.')).toBeOnTheScreen()
    expect(screen.getByDisplayValue('10:00')).toBeOnTheScreen()
    expect(screen.queryByRole('button', { name: 'Deshacer' })).toBeNull()
    fireEvent.press(screen.getByRole('button', { name: 'Reintentar' }))
    await waitFor(() => expect(mockPost).toHaveBeenCalledTimes(2))
    expect(cuerpo(1)).toEqual(cuerpo(0))
  })

  it('si está en un viaje muestra el motivo, "Ver el viaje" y solo "Cerrar"', async () => {
    const { ApiError } = jest.requireActual('@/core/api/client')
    const texto = 'Esta tarea está cargada en el viaje HR-0142. Sacala del viaje antes de reprogramarla.'
    mockPost.mockRejectedValue(new ApiError(409, texto, undefined, 'TareaEnUnViaje', { hojaDeRutaId: 'h1', codigo: 'HR-0142' }))
    await abrirFormulario()
    confirmar()

    expect(await screen.findByText(texto)).toBeOnTheScreen()
    expect(screen.queryByRole('button', { name: 'Reprogramar' })).toBeNull()
    expect(screen.getByRole('button', { name: 'Cerrar' })).toBeOnTheScreen()
    fireEvent.press(screen.getByRole('button', { name: 'Ver el viaje' }))
    expect(mockViajes).toHaveBeenCalled()
  })

  it('"Ver el viaje" se decide por el código del error, no por la forma de lo que adjunta', async () => {
    const { ApiError } = jest.requireActual('@/core/api/client')
    mockPost.mockRejectedValue(new ApiError(409, 'Otro rechazo.', undefined, 'TareaYaEnUnaHoja', { hojaDeRutaId: 'h1', codigo: 'HR-0142' }))
    await abrirFormulario()
    confirmar()

    expect(await screen.findByText('Otro rechazo.')).toBeOnTheScreen()
    expect(screen.queryByRole('button', { name: 'Ver el viaje' })).toBeNull()
  })

  it.each([
    ['Marcar hecho', 'Pendiente', mockPost],
    ['Desmarcar hecho', 'Pagado', mockDelete],
  ] as const)('"%s": un 409 de viaje muestra el mensaje del servidor', async (boton, estado, llamada) => {
    const { ApiError } = jest.requireActual('@/core/api/client')
    const texto = 'Esta tarea está cargada en el viaje HR-0142. Sacala del viaje antes de reprogramarla.'
    llamada.mockRejectedValue(new ApiError(409, texto, undefined, 'TareaEnUnViaje', { hojaDeRutaId: 'h1', codigo: 'HR-0142' }))
    eventos = [{ ...EVENTO, estado }]
    pintar()
    fireEvent.press(await screen.findByLabelText(/^Llamar a la imprenta, /))
    fireEvent.press(await screen.findByRole('button', { name: boton }))

    expect(await screen.findByText(texto)).toBeOnTheScreen()
    expect(llamada).toHaveBeenCalled()
  })

  it('en tablet se reprograma igual', async () => {
    Object.assign(mockSize, { width: 820, isTablet: true })
    await abrirFormulario()
    confirmar()

    await waitFor(() => expect(mockPost).toHaveBeenCalled())
  })

  it('al editar, un 409 de viaje muestra el mensaje y conserva lo escrito', async () => {
    const { ApiError } = jest.requireActual('@/core/api/client')
    const texto = 'Esta tarea está cargada en un viaje. Sacala del viaje antes de reprogramarla.'
    mockPut.mockRejectedValue(new ApiError(409, texto, undefined, 'TareaEnUnViaje', { hojaDeRutaId: 'h1', codigo: 'HR-0142' }))
    pintar()
    fireEvent.press(await screen.findByLabelText(ROTULO))
    fireEvent.changeText(await screen.findByLabelText('Título'), 'Otro título')
    fireEvent.press(screen.getByRole('button', { name: 'Guardar cambios' }))

    expect(await screen.findByText(texto)).toBeOnTheScreen()
    expect(screen.getByDisplayValue('Otro título')).toBeOnTheScreen()
  })
})
