import { AppState } from 'react-native'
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
  Accuracy: { Balanced: 3, High: 4 },
  getProviderStatusAsync: jest.fn(),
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
const viajando = () => comenzarRegistroGps('viaje-1', U)
const minuto = (n: number) => LAS_0804 + n * 60_000
const ultimoAviso = () => loc.startLocationUpdatesAsync.mock.calls.at(-1)?.[1]?.foregroundService
const pantalla = AppState as unknown as { currentState: string }
const aSegundoPlano = () => {
  pantalla.currentState = 'background'
  loc.startLocationUpdatesAsync.mockImplementation(async () => { throw new Error('Foreground service cannot be started when the application is in the background') })
}
const aPrimerPlano = () => {
  pantalla.currentState = 'active'
  loc.startLocationUpdatesAsync.mockImplementation(async () => { andando = true })
}

beforeEach(async () => {
  jest.useFakeTimers({ now: LAS_0804 })
  loc.hasServicesEnabledAsync.mockResolvedValue(true)
  loc.getProviderStatusAsync.mockResolvedValue({ networkAvailable: true } as never)
  loc.getForegroundPermissionsAsync.mockResolvedValue(permiso(true))
  loc.requestForegroundPermissionsAsync.mockResolvedValue(permiso(true))
  loc.hasStartedLocationUpdatesAsync.mockImplementation(async () => andando)
  aPrimerPlano()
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

describe('reloj del teléfono adelantado y después corregido', () => {
  /** En el teléfono la lectura se toma unos segundos antes de que llegue. */
  const llegaConDemora = (ms: number) => { jest.setSystemTime(ms); return tarea({ data: { locations: [lectura(ms - 3_000)] }, error: null }) }
  const cadaMinuto = async (desde: number, hasta: number) => {
    for (let m = desde; m <= hasta; m++) await llegaConDemora(minuto(m))
  }
  const minutosRedondos = () => minutosGuardados().map(Math.round)

  it('entró con la hora adelantada: corregida, guarda al intervalo normal', async () => {
    sale()
    await turno()
    jest.setSystemTime(minuto(180))
    entra(U)
    jest.setSystemTime(minuto(0))
    await iniciarJornada(U)
    await cadaMinuto(1, 11)
    expect(minutosRedondos()).toEqual([1, 6, 11])
  })

  it('el último punto quedó adelantado: no frena a los siguientes', async () => {
    await iniciarJornada(U)
    await llegaConDemora(minuto(181))
    await cadaMinuto(2, 12)
    expect(minutosRedondos()).toEqual([2, 7, 12, 181])
  })

  it('inició con la hora adelantada y sin señal: el inicio que se manda no es posterior a ningún punto', async () => {
    jest.setSystemTime(minuto(180))
    await iniciarJornada(U)
    await cadaMinuto(1, 11)
    expect(minutosRedondos()).toEqual([1, 6, 11])
    conSenal()
    mockPedido.mockClear()
    await llegaConDemora(minuto(16))
    const inicio = mockPedido.mock.calls.find(([m, u]) => m === 'POST' && u === '/api/v1/Jornadas')![2]
    expect(Date.parse(inicio.iniciadaEn)).toBeLessThanOrEqual(Math.min(...puntosEnviados.map((p) => Date.parse(p))))
    expect(puntosEnviados).toHaveLength(4)
  })

  it('inició con la hora un día adelantada: el cierre automático vuelve a ser el de hoy', async () => {
    jest.setSystemTime(minuto(24 * 60))
    await iniciarJornada(U)
    await cadaMinuto(1, 1)
    expect(leerJornada(U).jornada?.cierreAutomaticoEl).toBe(new Date(LAS_21).toISOString())
    await llegaA(LAS_21)
    expect(andando).toBe(false)
  })

  it('una lectura guardada de horas o días antes no mueve el inicio ni el cierre, ni se guarda', async () => {
    jest.setSystemTime(minuto(180))
    await iniciarJornada(U)
    const antes = leerJornada(U).jornada
    jest.setSystemTime(minuto(1))
    await tarea({ data: { locations: [lectura(minuto(-24 * 60)), lectura(minuto(-180))] }, error: null })
    expect(leerJornada(U).jornada).toEqual(antes)
    expect(minutosGuardados()).toEqual([])
  })

  it('un inicio que el servidor ya confirmó no se cambia, y los puntos se guardan igual', async () => {
    conSenal()
    await iniciarJornada(U)
    jest.setSystemTime(minuto(-30))
    await llegaConDemora(minuto(-29))
    expect(leerJornada(U).jornada?.iniciadaEn).toBe(new Date(LAS_0804).toISOString())
    expect(puntosEnviados).toHaveLength(1)
  })
})

describe('quien maneja y vende a la vez (D5)', () => {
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

  const PASOS = {
    iniciaViaje: viajando, iniciaJornada: () => iniciarJornada(U),
    terminaViaje: () => terminarRegistroGps('viaje-1', U), cierraJornada: () => cerrarJornada(U),
  }
  it.each<(keyof typeof PASOS)[]>([
    ['iniciaViaje', 'iniciaJornada', 'terminaViaje', 'cierraJornada'],
    ['iniciaViaje', 'iniciaJornada', 'cierraJornada', 'terminaViaje'],
    ['iniciaJornada', 'iniciaViaje', 'terminaViaje', 'cierraJornada'],
    ['iniciaJornada', 'iniciaViaje', 'cierraJornada', 'terminaViaje'],
    ['iniciaViaje', 'terminaViaje', 'iniciaJornada', 'cierraJornada'],
    ['iniciaJornada', 'cierraJornada', 'iniciaViaje', 'terminaViaje'],
  ])('en el orden %s, %s, %s, %s la tarea corre justo mientras alguno la necesita', async (...orden) => {
    const abiertos = { Viaje: false, Jornada: false }
    let m = 0
    let conViaje = 0
    let tramosDeJornada = 0
    for (const paso of orden) {
      await PASOS[paso]()
      abiertos[paso.endsWith('Viaje') ? 'Viaje' : 'Jornada'] = paso.startsWith('inicia')
      expect(andando).toBe(abiertos.Viaje || abiertos.Jornada)
      if (abiertos.Jornada) tramosDeJornada += 1
      for (let i = 0; i < 6; i++) {
        m += 1
        if (andando) await llegaA(minuto(m))
        else jest.setSystemTime(minuto(m))
        if (abiertos.Viaje) conViaje += 1
      }
    }
    expect(leerPosiciones(U)).toHaveLength(conViaje)
    expect(minutosGuardados().length).toBeGreaterThanOrEqual(tramosDeJornada)
    expect(andando).toBe(false)
  })

  it('el chofer solo ve el aviso de siempre; con la jornada abierta, uno que vale para los dos', async () => {
    await viajando()
    expect(ultimoAviso()).toEqual({ notificationTitle: 'Viaje en curso', notificationBody: 'Con la ubicación prendida, la oficina ve tu recorrido.' })
    await iniciarJornada(U)
    expect(ultimoAviso()).toEqual({ notificationTitle: 'Recorrido en curso', notificationBody: 'Con la ubicación prendida se guarda tu recorrido.' })
  })

  it('si el viaje termina en segundo plano, a quien solo vende no le queda el aviso del viaje', async () => {
    await viajando()
    await iniciarJornada(U)
    const visible = ultimoAviso()
    aSegundoPlano()
    await terminarRegistroGps('viaje-1', U)
    expect(andando).toBe(true)
    expect(JSON.stringify(visible)).not.toMatch(/oficina|viaje/i)
    aPrimerPlano()
    await revisarRegistro(U)
    expect(ultimoAviso()).toEqual({ notificationTitle: 'Recorrido en curso', notificationBody: 'Con la ubicación prendida se guarda tu recorrido.' })
  })

  it('un cambio de red en segundo plano, después de apagar y prender la ubicación, no corta el viaje ni la jornada', async () => {
    await viajando()
    await iniciarJornada(U)
    await llegaA(minuto(1))
    loc.hasServicesEnabledAsync.mockResolvedValue(false)
    await revisarRegistro(U)
    loc.hasServicesEnabledAsync.mockResolvedValue(true)
    aSegundoPlano()
    await revisarRegistro(U)
    expect(andando).toBe(true)
    await llegaA(minuto(7))
    expect(leerPosiciones(U)).toHaveLength(2)
    expect(minutosGuardados()).toEqual([1, 7])
    // Al volver a la app se rearma, que es lo que recupera una tarea arrancada sin proveedor.
    aPrimerPlano()
    loc.stopLocationUpdatesAsync.mockClear()
    await revisarRegistro(U)
    expect(loc.stopLocationUpdatesAsync).toHaveBeenCalledTimes(1)
    expect(andando).toBe(true)
  })
})

describe('sesión y reinicio', () => {
  it('con otra persona en el mismo teléfono, nada del viaje ni de la jornada anterior se registra ni se manda', async () => {
    await viajando()
    await iniciarJornada(U)
    await llegaA(minuto(1))
    sale()
    await turno()
    entra('u2')
    await iniciarJornada('u2')
    conSenal()
    mockPedido.mockClear()
    await llegaA(minuto(7))
    expect(colaPuntos.leer(U)).toHaveLength(1)
    expect(leerPosiciones(U)).toHaveLength(1)
    expect(leerPosiciones('u2')).toEqual([])
    expect(mockPedido.mock.calls.filter(([, u]) => String(u).includes('hojas-ruta'))).toEqual([])
  })

  it('al volver a entrar, una lectura tomada durante la sesión de otra persona no es de esta jornada', async () => {
    await iniciarJornada(U)
    await llegaA(minuto(1))
    sale()
    await turno()
    jest.setSystemTime(minuto(40))
    entra('u2')
    await turno()
    sale()
    await turno()
    jest.setSystemTime(minuto(70))
    entra(U)
    await revisarRegistro(U)
    await tarea({ data: { locations: [lectura(minuto(50))] }, error: null })
    expect(minutosGuardados()).toEqual([1])
    await llegaA(minuto(71))
    expect(minutosGuardados()).toEqual([1, 71])
  })

  it('al arrancar de cero con la sesión ya guardada no cuenta como volver a entrar', () => {
    jest.isolateModules(() => {
      const { storage: guardado } = require('@/core/utils/storage') as typeof import('@/core/utils/storage')
      const user = useAuthStore.getState().user
      guardado.set('forward-auth-secure-v2', JSON.stringify({ state: { isAuthenticated: true, user }, version: 0 }))
      guardado.set('jornada-sesion-desde', JSON.stringify({ usuarioId: U, desde: 1 }))
      require('../lib/registroJornada')
      const auth = require('@/features/auth/store/auth.store') as typeof import('@/features/auth/store/auth.store')
      expect(auth.useAuthStore.getState().user?.id).toBe(U)
      expect(guardado.getString('jornada-sesion-desde')).toBe(JSON.stringify({ usuarioId: U, desde: 1 }))
    })
  })

  it('sin el dato de cuándo entró (sesión de una versión anterior) no se descarta nada', async () => {
    await iniciarJornada(U)
    storage.remove('jornada-sesion-desde')
    await llegaA(minuto(1))
    expect(minutosGuardados()).toEqual([1])
  })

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

  it('con la ubicación por red apagada las pide al chip GPS', async () => {
    await empezar()
    loc.getProviderStatusAsync.mockResolvedValue({ networkAvailable: false } as never)
    enVivoHasta = new Date(LAS_0804 + 10 * 60_000).toISOString()
    const minuto = llegaA(LAS_0804)
    await jest.advanceTimersByTimeAsync(59_000)
    await minuto
    expect(loc.getCurrentPositionAsync).toHaveBeenCalledWith({ accuracy: 4, mayShowUserSettingsDialog: false })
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

it('las posiciones del viaje guardadas por la versión anterior se mandan igual', async () => {
  const vieja = { hojaDeRutaId: 'viaje-9', latitud: -34.5, longitud: -58.5, precisionMetros: 5, velocidadKmh: 0, registradaEn: '2026-12-21T11:00:00.000Z' }
  storage.set(`posiciones-viaje:${U}`, JSON.stringify([vieja]))
  storage.set('gps-viaje:activo', JSON.stringify({ hojaDeRutaId: 'viaje-9', usuarioId: U }))
  andando = true
  conSenal()
  await llegaA(minuto(1))
  const envios = mockPedido.mock.calls.filter(([, u]) => String(u).includes('hojas-ruta/viaje-9'))
  expect(envios).toHaveLength(1)
  expect(envios[0][2].posiciones.map((p: { registradaEn: string }) => p.registradaEn)).toEqual([vieja.registradaEn, new Date(minuto(1)).toISOString()])
  expect(leerPosiciones(U)).toEqual([])
  expect(loc.stopLocationUpdatesAsync).not.toHaveBeenCalled()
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
