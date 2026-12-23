import { AppState } from 'react-native'
import * as Location from 'expo-location'
import * as TaskManager from 'expo-task-manager'
import { configureApiClient } from '@/core/api/client'
import {
  dejarCorrer, instalarRed, pedidosPorFetch, pedidosPorXhr, seguir, type PedidoFalso, type RespuestaFalsa,
} from '@/core/api/__testing__/pantallaApagada'
import { storage } from '@/core/utils/storage'
import { useAuthStore } from '@/features/auth/store/auth.store'
import { TAREA_GPS } from '@/features/logistica/gps/registroGps'
import { iniciarJornada } from '../lib/acciones'
import { colaPuntos } from '../lib/colaPuntos'
import { sincronizarJornada } from '../lib/sincronizar'

jest.mock('expo-location', () => ({
  Accuracy: { Balanced: 3, High: 4 },
  getProviderStatusAsync: jest.fn(async () => ({ networkAvailable: true })),
  getForegroundPermissionsAsync: jest.fn(async () => ({ granted: true, canAskAgain: true })),
  requestForegroundPermissionsAsync: jest.fn(async () => ({ granted: true, canAskAgain: true })),
  startLocationUpdatesAsync: jest.fn(async () => {}),
  stopLocationUpdatesAsync: jest.fn(async () => {}),
  hasStartedLocationUpdatesAsync: jest.fn(async () => true),
  hasServicesEnabledAsync: jest.fn(async () => true),
  getCurrentPositionAsync: jest.fn(),
}))
jest.mock('expo-notifications', () => ({
  requestPermissionsAsync: jest.fn(async () => ({})),
  scheduleNotificationAsync: jest.fn(async () => 'x'),
  cancelScheduledNotificationAsync: jest.fn(async () => {}),
  SchedulableTriggerInputTypes: { DATE: 'date' },
}))
jest.mock('expo-task-manager', () => ({ defineTask: jest.fn() }))
jest.mock('expo-crypto', () => ({ ...jest.requireActual('expo-crypto'), randomUUID: () => 'tel-1' }))

/*
 * El teléfono en el bolsillo: el cliente de la API es el de verdad, la red contesta y los relojes de JS no corren. Solo
 * avanza la hora del sistema; `advanceTimers` aparece únicamente donde la pantalla se prende.
 */
const U = 'u1'
const INICIO = Date.parse('2026-12-21T11:04:00Z')
const tarea = (TaskManager.defineTask as jest.Mock).mock.calls.find(([n]) => n === TAREA_GPS)![1] as (b: { data?: unknown; error: null }) => Promise<void>
const lectura = (timestamp: number) => ({ timestamp, coords: { latitude: -34.1, longitude: -58.6, accuracy: 10, speed: 0 } }) as Location.LocationObject
const posicionActual = Location.getCurrentPositionAsync as jest.Mock
const pantalla = AppState as unknown as { currentState: string }
const segundosDe = (horas: string[]) => horas.map((h) => (Date.parse(h) - INICIO) / 1000)

let enVivoHasta: string | null
let enviados: string[]
let alMandarPuntos: () => RespuestaFalsa | undefined
const servidor = ({ url, cuerpo }: PedidoFalso): RespuestaFalsa => {
  if (url.endsWith('/posiciones')) {
    const falla = alMandarPuntos()
    if (falla !== undefined) return falla
    enviados.push(...(JSON.parse(cuerpo as string) as { posiciones: { registradaEn: string }[] }).posiciones.map((p) => p.registradaEn))
    return { status: 200, cuerpo: { succeeded: true, data: { recibidas: 1, descartadas: 0, jornadaAbierta: true, enVivoHasta } } }
  }
  if (url.endsWith('/en-vivo')) return { status: 200, cuerpo: { succeeded: true, data: { jornadaAbierta: true, enVivoHasta } } }
  return {
    status: 200,
    cuerpo: { succeeded: true, data: {
      id: 'tel-1', iniciadaEn: new Date(INICIO).toISOString(), cerradaEn: null,
      cierreAutomaticoEl: new Date(INICIO + 12 * 3_600_000).toISOString(), cerradaSola: false, conUbicacion: true, resumen: {},
    } },
  }
}
/** Una lectura de la tarea a los `s` segundos del inicio; devuelve si el evento de la tarea terminó. */
const llega = async (s: number) => {
  jest.setSystemTime(INICIO + s * 1000)
  const evento = seguir(tarea({ data: { locations: [lectura(INICIO + s * 1000)] }, error: null }))
  await dejarCorrer()
  return evento
}

beforeEach(async () => {
  jest.useFakeTimers({ now: INICIO })
  pantalla.currentState = 'active'
  useAuthStore.setState({ user: null, isAuthenticated: false } as never)
  await dejarCorrer()
  storage.clearAll()
  enVivoHasta = null
  enviados = []
  alMandarPuntos = () => undefined
  posicionActual.mockReset().mockImplementation(async () => lectura(Date.now()))
  configureApiClient({ getToken: () => 't', getRefreshToken: () => 'r', onTokensRefreshed: jest.fn(), onUnauthorized: jest.fn() })
  instalarRed(servidor)
  useAuthStore.setState({ user: { id: U }, isAuthenticated: true } as never)
  const inicio = seguir(iniciarJornada(U))
  await dejarCorrer()
  expect(inicio.fin).toBe('bien')
  pantalla.currentState = 'background'
})
afterEach(async () => {
  // Corta la ráfaga que haya quedado: el estado vive en el módulo.
  useAuthStore.setState({ user: null, isAuthenticated: false } as never)
  await dejarCorrer()
  jest.useRealTimers()
  pantalla.currentState = 'active'
})

it('los pedidos de la jornada no usan fetch ni con la pantalla prendida', async () => {
  pantalla.currentState = 'active'
  const envio = seguir(sincronizarJornada(U))
  await dejarCorrer()
  expect(envio.fin).toBe('bien')
  expect(pedidosPorXhr.length).toBeGreaterThan(0)
  for (const p of pedidosPorXhr) expect(p.plazoMs).toBe(15_000)
  expect(pedidosPorFetch).toEqual([])
})

it('el segundo punto sale aunque ningún reloj haya corrido desde el primero', async () => {
  const primero = await llega(0)
  const segundo = await llega(300)
  expect(segundosDe(enviados)).toEqual([0, 300])
  expect([primero.fin, segundo.fin]).toEqual(['bien', 'bien'])
  expect(colaPuntos.leer(U)).toEqual([])
})

it.each(['plazo', 'plazoAndroid', 'sinRed'] as const)('un envío perdido (%s) no traba la fila: lo guardado sale con la lectura siguiente', async (fin) => {
  alMandarPuntos = () => fin
  expect((await llega(0)).fin).toBe('bien')
  expect(colaPuntos.leer(U)).toHaveLength(1)
  alMandarPuntos = () => undefined
  await llega(300)
  expect(segundosDe(enviados)).toEqual([0, 300])
  expect(colaPuntos.leer(U)).toEqual([])
})

it('la respuesta de la consulta prende las lecturas seguidas: desde ahí se guarda y se manda cada lectura de la tarea', async () => {
  await llega(0)
  enVivoHasta = new Date(INICIO + 30 * 60_000).toISOString()
  const eventos = [await llega(60), await llega(120), await llega(180)]
  // La de 60 s se guarda recién cuando la consulta contesta: esa lectura ya pasó, la siguiente entra.
  expect(segundosDe(enviados)).toEqual([0, 120, 180])
  expect(eventos.map((e) => e.fin)).toEqual(['bien', 'bien', 'pendiente'])
  enVivoHasta = null
  const ultimo = await llega(240)
  expect(segundosDe(enviados)).toEqual([0, 120, 180, 240])
  expect([...eventos, ultimo].map((e) => e.fin)).toEqual(['bien', 'bien', 'bien', 'bien'])
  expect(posicionActual).not.toHaveBeenCalled()
})

it('después de una ráfaga cortada puede empezar otra, y corre cuando la pantalla se prende', async () => {
  enVivoHasta = new Date(INICIO + 30 * 60_000).toISOString()
  await llega(0)
  await llega(60)
  await jest.advanceTimersByTimeAsync(46_000)
  await dejarCorrer()
  expect(segundosDe(enviados)).toEqual([0, 60, 75, 90, 105])
})

it('una ráfaga cortada mientras espera la ubicación no guarda ese punto cuando llega tarde', async () => {
  enVivoHasta = new Date(INICIO + 30 * 60_000).toISOString()
  let entregar: (l: Location.LocationObject) => void = () => {}
  posicionActual.mockImplementation(() => new Promise((listo) => { entregar = listo }))
  const primero = await llega(0)
  await jest.advanceTimersByTimeAsync(15_000)
  expect(posicionActual).toHaveBeenCalledTimes(1)
  expect(primero.fin).toBe('pendiente')
  await llega(60)
  expect(primero.fin).toBe('bien')
  entregar(lectura(INICIO + 80_000))
  await dejarCorrer()
  expect(segundosDe(enviados)).toEqual([0, 60])
  expect(colaPuntos.leer(U)).toEqual([])
})

it('cerrar la sesión también suelta la espera', async () => {
  enVivoHasta = new Date(INICIO + 30 * 60_000).toISOString()
  const evento = await llega(0)
  expect(evento.fin).toBe('pendiente')
  useAuthStore.setState({ user: null, isAuthenticated: false } as never)
  await dejarCorrer()
  expect(evento.fin).toBe('bien')
})
