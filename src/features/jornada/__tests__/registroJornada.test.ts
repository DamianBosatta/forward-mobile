import * as Location from 'expo-location'
import * as Notifications from 'expo-notifications'
import * as TaskManager from 'expo-task-manager'
import { logger } from '@/core/utils/logger'
import { storage } from '@/core/utils/storage'
import { useAuthStore } from '@/features/auth/store/auth.store'
import { leerPosiciones } from '@/features/logistica/gps/colaPosiciones'
import { comenzarRegistroGps, terminarRegistroGps, TAREA_GPS } from '@/features/logistica/gps/registroGps'
import { cerrarJornada, iniciarJornada, revisarRegistro } from '../lib/acciones'
import { colaPuntos } from '../lib/colaPuntos'
import { leerJornada } from '../lib/estadoJornada'
import { useUiJornada } from '../lib/uiJornada'

jest.mock('expo-location', () => ({
  Accuracy: { Balanced: 3 },
  getForegroundPermissionsAsync: jest.fn(),
  requestForegroundPermissionsAsync: jest.fn(),
  startLocationUpdatesAsync: jest.fn(),
  stopLocationUpdatesAsync: jest.fn(),
  hasStartedLocationUpdatesAsync: jest.fn(),
  hasServicesEnabledAsync: jest.fn(),
  getCurrentPositionAsync: jest.fn(),
}))
jest.mock('expo-notifications', () => ({
  requestPermissionsAsync: jest.fn(async () => ({})),
  scheduleNotificationAsync: jest.fn(async () => 'x'),
  cancelScheduledNotificationAsync: jest.fn(async () => {}),
  SchedulableTriggerInputTypes: { DATE: 'date' },
}))
jest.mock('expo-task-manager', () => ({ defineTask: jest.fn() }))
let mockN = 0
jest.mock('expo-crypto', () => ({ ...jest.requireActual('expo-crypto'), randomUUID: () => `tel-${++mockN}` }))
const mockPedido = jest.fn()
jest.mock('@/core/api/client', () => ({
  ...jest.requireActual('@/core/api/client'),
  api: {
    get: (u: string) => mockPedido('GET', u),
    post: (u: string, b?: unknown) => mockPedido('POST', u, b),
    put: (u: string, b?: unknown) => mockPedido('PUT', u, b),
  },
}))

const loc = Location as jest.Mocked<typeof Location>
const tarea = (TaskManager.defineTask as jest.Mock).mock.calls.find(([n]) => n === TAREA_GPS)![1] as (b: { data?: unknown; error: null }) => Promise<void>
const U = 'u1'
const LAS_0804 = Date.parse('2026-12-21T11:04:00Z')
const LAS_21 = Date.parse('2026-12-22T00:00:00Z')
const permiso = (granted: boolean) => ({ granted, canAskAgain: true }) as never
const lectura = (timestamp: number) => ({ timestamp, coords: { latitude: -34.123456, longitude: -58.654321, accuracy: 10, speed: 0 } }) as Location.LocationObject
/** Una lectura de la tarea, en ese momento. */
const llegaA = (ms: number) => { jest.setSystemTime(ms); return tarea({ data: { locations: [lectura(ms)] }, error: null }) }
const minutosGuardados = () => colaPuntos.leer(U).map((p) => (Date.parse(p.registradaEn) - LAS_0804) / 60_000)
const entra = (id: string) => useAuthStore.setState({ user: { id }, isAuthenticated: true } as never)
const sale = () => useAuthStore.setState({ user: null, isAuthenticated: false } as never)
const turno = async () => { for (let i = 0; i < 20; i++) await Promise.resolve() }
let andando = false
let enVivoHasta: string | null = null
let puntosEnviados: string[] = []

const conSenal = () => mockPedido.mockImplementation(async (_m: string, url: string, cuerpo?: { posiciones?: { registradaEn: string }[] }) => {
  if (url.includes('hojas-ruta')) return undefined
  if (url.endsWith('/posiciones')) {
    puntosEnviados.push(...cuerpo!.posiciones!.map((p) => p.registradaEn))
    return { recibidas: 1, descartadas: 0, jornadaAbierta: true, enVivoHasta }
  }
  if (url.endsWith('/en-vivo')) return { jornadaAbierta: true, enVivoHasta }
  return {
    id: 'tel-1', iniciadaEn: new Date(LAS_0804).toISOString(), cerradaEn: null, cierreAutomaticoEl: new Date(LAS_21).toISOString(),
    cerradaSola: false, conUbicacion: true, resumen: {},
  }
})
const sinSenal = () => mockPedido.mockRejectedValue(new TypeError('Network request failed'))

beforeEach(async () => {
  jest.useFakeTimers({ now: LAS_0804 })
  loc.hasServicesEnabledAsync.mockResolvedValue(true)
  loc.getForegroundPermissionsAsync.mockResolvedValue(permiso(true))
  loc.requestForegroundPermissionsAsync.mockResolvedValue(permiso(true))
  loc.hasStartedLocationUpdatesAsync.mockImplementation(async () => andando)
  loc.startLocationUpdatesAsync.mockImplementation(async () => { andando = true })
  loc.stopLocationUpdatesAsync.mockImplementation(async () => { andando = false })
  loc.getCurrentPositionAsync.mockImplementation(async () => lectura(Date.now()))
  sale()
  await turno()
  storage.clearAll()
  andando = false
  enVivoHasta = null
  puntosEnviados = []
  mockN = 0
  mockPedido.mockReset()
  sinSenal()
  entra(U)
  jest.clearAllMocks()
  sinSenal()
})
afterEach(() => jest.useRealTimers())

describe('un punto cada 5 minutos (S2)', () => {
  it('de una lectura por minuto guarda una cada cinco, con su hora', async () => {
    await iniciarJornada(U)
    for (let m = 0; m <= 11; m++) await llegaA(LAS_0804 + m * 60_000)
    expect(minutosGuardados()).toEqual([0, 5, 10])
  })

  it('unos segundos de menos entre lecturas no la corren un minuto', async () => {
    await iniciarJornada(U)
    await llegaA(LAS_0804 + 1_000)
    await llegaA(LAS_0804 + 5 * 60_000 - 2_000)
    expect(minutosGuardados()).toHaveLength(2)
  })

  it('una lectura vieja, de antes de iniciar, no es de la jornada', async () => {
    await iniciarJornada(U)
    await tarea({ data: { locations: [lectura(LAS_0804 - 60_000)] }, error: null })
    expect(minutosGuardados()).toEqual([])
  })

  it('a las 21:00 deja de guardar y suelta la tarea, también sin señal (S3)', async () => {
    await iniciarJornada(U)
    await llegaA(LAS_21 - 60_000)
    expect(minutosGuardados()).toHaveLength(1)
    await llegaA(LAS_21)
    expect(minutosGuardados()).toHaveLength(1)
    expect(andando).toBe(false)
  })
})

describe('quien maneja y vende a la vez (D5)', () => {
  const viajando = () => comenzarRegistroGps('viaje-1', U)

  it('cada lectura va al viaje, y a la jornada cuando le toca', async () => {
    await iniciarJornada(U)
    await viajando()
    for (let m = 1; m <= 6; m++) await llegaA(LAS_0804 + m * 60_000)
    expect(leerPosiciones(U)).toHaveLength(6)
    expect(minutosGuardados()).toEqual([1, 6])
  })

  it('cerrar la jornada no frena el viaje', async () => {
    await viajando()
    await iniciarJornada(U)
    await cerrarJornada(U)
    expect(andando).toBe(true)
    await llegaA(LAS_0804 + 60_000)
    expect(leerPosiciones(U)).toHaveLength(1)
    expect(minutosGuardados()).toEqual([])
  })

  it('terminar el viaje no frena la jornada', async () => {
    await iniciarJornada(U)
    await viajando()
    await terminarRegistroGps('viaje-1', U)
    expect(andando).toBe(true)
    const deViaje = leerPosiciones(U).length
    await llegaA(LAS_0804 + 60_000)
    expect(minutosGuardados()).toEqual([1])
    expect(leerPosiciones(U)).toHaveLength(deViaje)
  })

  it('el cierre automático de la jornada tampoco frena el viaje', async () => {
    await iniciarJornada(U)
    await viajando()
    await llegaA(LAS_21 + 60_000)
    expect(andando).toBe(true)
    expect(leerPosiciones(U)).toHaveLength(1)
    expect(minutosGuardados()).toEqual([])
  })
})

describe('sesión y reinicio', () => {
  it('cerrar sesión corta el registro y el recordatorio; lo de otra persona no se mezcla', async () => {
    await iniciarJornada(U)
    await llegaA(LAS_0804 + 60_000)
    sale()
    await turno()
    expect(andando).toBe(false)
    expect(Notifications.cancelScheduledNotificationAsync).toHaveBeenCalledWith('jornada-recordatorio')
    entra('u2')
    await llegaA(LAS_0804 + 10 * 60_000)
    expect(colaPuntos.leer('u2')).toEqual([])
    expect(minutosGuardados()).toEqual([1])
  })

  it('al volver a abrir la app sigue la misma jornada: rearma la tarea y no guarda antes de tiempo', async () => {
    await iniciarJornada(U)
    await llegaA(LAS_0804 + 60_000)
    await revisarRegistro(U)
    expect(andando).toBe(true)
    await llegaA(LAS_0804 + 3 * 60_000)
    expect(minutosGuardados()).toEqual([1])
    expect(leerJornada(U).jornada?.id).toBe('tel-1')
  })
})

describe('lecturas más seguidas a pedido del servidor (S6)', () => {
  const empezar = async () => {
    conSenal()
    await iniciarJornada(U)
    loc.startLocationUpdatesAsync.mockClear()
    loc.stopLocationUpdatesAsync.mockClear()
  }
  const segundos = () => puntosEnviados.map((r) => (Date.parse(r) - LAS_0804) / 1000)

  it('mientras dura manda una cada 15 segundos sin tocar la tarea, el aviso ni las pantallas, y sin log', async () => {
    const logs = (['warn', 'error'] as const).map((n) => jest.spyOn(logger, n))
    await empezar()
    const antes = { ui: useUiJornada.getState(), avisos: (Notifications.scheduleNotificationAsync as jest.Mock).mock.calls.length }
    enVivoHasta = new Date(LAS_0804 + 10 * 60_000).toISOString()
    const minuto = llegaA(LAS_0804)
    await jest.advanceTimersByTimeAsync(59_000)
    await minuto
    expect(segundos()).toEqual([0, 15, 30, 45])
    expect(loc.getCurrentPositionAsync).toHaveBeenCalledWith({ accuracy: 3, mayShowUserSettingsDialog: false })
    expect(loc.startLocationUpdatesAsync).not.toHaveBeenCalled()
    expect(loc.stopLocationUpdatesAsync).not.toHaveBeenCalled()
    expect(useUiJornada.getState()).toEqual(antes.ui)
    expect(Notifications.scheduleNotificationAsync).toHaveBeenCalledTimes(antes.avisos)
    for (const l of logs) expect(l).not.toHaveBeenCalled()
    expect(storage.getAllKeys().map((k) => storage.getString(k)).join()).not.toMatch(/vivo"?:"?\d{4}|enVivoHasta/i)
  })

  it('entre puntos pregunta en cada lectura; al terminar vuelve a uno cada 5 minutos', async () => {
    await empezar()
    await llegaA(LAS_0804)
    enVivoHasta = new Date(LAS_0804 + 75_000).toISOString()
    const minuto = llegaA(LAS_0804 + 60_000)
    await jest.advanceTimersByTimeAsync(59_000)
    await minuto
    expect(mockPedido).toHaveBeenCalledWith('GET', '/api/v1/Jornadas/tel-1/en-vivo')
    enVivoHasta = null
    await llegaA(LAS_0804 + 2 * 60_000)
    expect(segundos()).toEqual([0])
  })

  it('cerrar la jornada corta las lecturas seguidas', async () => {
    await empezar()
    enVivoHasta = new Date(LAS_0804 + 10 * 60_000).toISOString()
    const minuto = llegaA(LAS_0804)
    await jest.advanceTimersByTimeAsync(16_000)
    await cerrarJornada(U)
    await jest.advanceTimersByTimeAsync(44_000)
    await minuto
    expect(segundos()).toEqual([0, 15])
  })

  it('el viaje sigue guardando una sola por minuto', async () => {
    await empezar()
    await comenzarRegistroGps('viaje-1', U)
    enVivoHasta = new Date(LAS_0804 + 10 * 60_000).toISOString()
    const minuto = llegaA(LAS_0804)
    await jest.advanceTimersByTimeAsync(59_000)
    await minuto
    const alViaje = mockPedido.mock.calls.filter(([, u]) => String(u).includes('hojas-ruta'))
    expect(alViaje).toHaveLength(1)
  })
})

it('nunca escribe coordenadas en el log', async () => {
  const warn = jest.spyOn(logger, 'warn').mockImplementation(() => {})
  await iniciarJornada(U)
  jest.spyOn(storage, 'set').mockImplementationOnce(() => { throw new Error('disco lleno') })
  await llegaA(LAS_0804 + 60_000)
  expect(warn).toHaveBeenCalled()
  expect(JSON.stringify(warn.mock.calls)).not.toMatch(/34\.12|58\.65/)
})

describe('falla del GPS', () => {
  it('con la ubicación del teléfono apagada avisa, y al prenderla rearma la tarea y saca el aviso', async () => {
    await iniciarJornada(U)
    loc.hasServicesEnabledAsync.mockResolvedValue(false)
    await revisarRegistro(U)
    expect(useUiJornada.getState().fallaGps).toBe(true)
    loc.hasServicesEnabledAsync.mockResolvedValue(true)
    loc.startLocationUpdatesAsync.mockClear()
    await revisarRegistro(U)
    expect(useUiJornada.getState().fallaGps).toBe(false)
    expect(loc.startLocationUpdatesAsync).toHaveBeenCalledTimes(1)
  })

  it('sin lecturas por más de tres intervalos también avisa', async () => {
    await iniciarJornada(U)
    jest.setSystemTime(LAS_0804 + 16 * 60_000)
    await revisarRegistro(U)
    expect(useUiJornada.getState().fallaGps).toBe(true)
  })
})
