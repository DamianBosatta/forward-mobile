import { AppState } from 'react-native'
import * as Location from 'expo-location'
import { logger } from '@/core/utils/logger'
import { storage } from '@/core/utils/storage'
import {
  TAREA_GPS, alRecibirLecturas, armarTareaGps, frenarTareaGps, registrarConsumidorGps, soltarTareaGps, type ConsumidorGps,
} from '../tareaCompartida'

jest.mock('expo-location', () => ({
  Accuracy: { Balanced: 3, High: 4 },
  getProviderStatusAsync: jest.fn(),
  startLocationUpdatesAsync: jest.fn(),
  stopLocationUpdatesAsync: jest.fn(),
  hasStartedLocationUpdatesAsync: jest.fn(),
}))
jest.mock('expo-task-manager', () => ({ defineTask: jest.fn() }))
const loc = Location as jest.Mocked<typeof Location>

const activos = { viaje: false, jornada: false }
const consumidor = (nombre: 'viaje' | 'jornada'): ConsumidorGps => ({
  nombre,
  aviso: { notificationTitle: `aviso ${nombre}`, notificationBody: 'cuerpo' },
  activo: () => activos[nombre],
  alRecibir: jest.fn(async () => {}),
})
const viaje = consumidor('viaje')
const jornada = consumidor('jornada')
const lectura = { timestamp: 1, coords: { latitude: -34.123456, longitude: -58.654321 } } as Location.LocationObject
let andando = false
const avisos = () => loc.startLocationUpdatesAsync.mock.calls.map(([, o]) => o?.foregroundService?.notificationTitle)
const COMPARTIDO = 'Recorrido en curso'
const enPantalla = (estado: 'active' | 'background') => { (AppState as unknown as { currentState: string }).currentState = estado }
/** Con la app en segundo plano Android rechaza todo arranque, también el de una tarea que ya corre. */
const aSegundoPlano = () => {
  enPantalla('background')
  loc.startLocationUpdatesAsync.mockImplementation(async () => { throw new Error('ForegroundServiceStartNotAllowed') })
}
const aPrimerPlano = () => {
  enPantalla('active')
  loc.startLocationUpdatesAsync.mockImplementation(async () => { andando = true })
}

const red = (networkAvailable?: boolean) => ({ networkAvailable }) as Location.LocationProviderStatus

beforeEach(async () => {
  registrarConsumidorGps(jornada)
  registrarConsumidorGps(viaje)
  loc.hasStartedLocationUpdatesAsync.mockImplementation(async () => andando)
  aPrimerPlano()
  loc.getProviderStatusAsync.mockResolvedValue(red(true))
  loc.stopLocationUpdatesAsync.mockImplementation(async () => { andando = false })
  activos.viaje = activos.jornada = false
  andando = true
  await frenarTareaGps()
  jest.clearAllMocks()
})

describe('una tarea de GPS para el viaje y la jornada (D5)', () => {
  it('con los dos a la vez hay una sola tarea, una lectura por minuto y el aviso no es de ninguno', async () => {
    activos.jornada = true
    await armarTareaGps()
    activos.viaje = true
    await armarTareaGps()
    expect(avisos()).toEqual(['aviso jornada', COMPARTIDO])
    for (const [nombre, o] of loc.startLocationUpdatesAsync.mock.calls) {
      expect(nombre).toBe(TAREA_GPS)
      expect(o).toMatchObject({ timeInterval: 60_000, accuracy: 3, distanceInterval: 0 })
    }
    expect(loc.stopLocationUpdatesAsync).not.toHaveBeenCalled()
  })

  it('iniciar la jornada con un viaje en curso no frena la tarea del viaje: solo le cambia el aviso', async () => {
    activos.viaje = true
    await armarTareaGps()
    activos.jornada = true
    await armarTareaGps()
    expect(avisos()).toEqual(['aviso viaje', COMPARTIDO])
    expect(loc.stopLocationUpdatesAsync).not.toHaveBeenCalled()
  })

  it.each(['viaje', 'jornada'] as const)('terminar %s no frena la tarea del otro; al terminar los dos, sí', async (primero) => {
    const otro = primero === 'viaje' ? 'jornada' : 'viaje'
    activos.viaje = activos.jornada = true
    await armarTareaGps()
    activos[primero] = false
    await soltarTareaGps()
    expect(loc.stopLocationUpdatesAsync).not.toHaveBeenCalled()
    expect(andando).toBe(true)
    expect(avisos().at(-1)).toBe(`aviso ${otro}`)
    activos[otro] = false
    await soltarTareaGps()
    expect(loc.stopLocationUpdatesAsync).toHaveBeenCalledTimes(1)
  })

  it('el aviso compartido vale para cualquiera de los dos: no habla del viaje, de la oficina ni de quién lo ve', async () => {
    activos.viaje = activos.jornada = true
    await armarTareaGps()
    const aviso = loc.startLocationUpdatesAsync.mock.calls[0][1]?.foregroundService
    expect(aviso).toEqual({ notificationTitle: COMPARTIDO, notificationBody: 'Con la ubicación prendida se guarda tu recorrido.' })
  })

  it.each(['viaje', 'jornada'] as const)('en segundo plano Android no deja cambiar el aviso: si termina %s, el otro sigue andando con el compartido', async (primero) => {
    const otro = primero === 'viaje' ? 'jornada' : 'viaje'
    activos.viaje = activos.jornada = true
    await armarTareaGps()
    aSegundoPlano()
    activos[primero] = false
    await expect(soltarTareaGps()).resolves.toBeUndefined()
    expect(loc.stopLocationUpdatesAsync).not.toHaveBeenCalled()
    expect(storage.getString('gps:aviso-activo')).toBe('compartido')
    // De vuelta en primer plano, el siguiente intento pone el propio.
    aPrimerPlano()
    await armarTareaGps()
    expect(avisos().at(-1)).toBe(`aviso ${otro}`)
  })

  it('reiniciar en segundo plano no frena la tarea: se reinicia una vez al volver a primer plano', async () => {
    activos.viaje = true
    await armarTareaGps()
    aSegundoPlano()
    await expect(armarTareaGps({ reiniciar: true })).resolves.toBe(false)
    expect(loc.stopLocationUpdatesAsync).not.toHaveBeenCalled()
    expect(andando).toBe(true)
    aPrimerPlano()
    await expect(armarTareaGps()).resolves.toBe(true)
    expect(loc.stopLocationUpdatesAsync).toHaveBeenCalledTimes(1)
    await expect(armarTareaGps()).resolves.toBe(false)
    expect(loc.stopLocationUpdatesAsync).toHaveBeenCalledTimes(1)
    expect(andando).toBe(true)
  })

  it('una tarea que ya estaba andando antes de esta versión es la del viaje: no se toca', async () => {
    andando = true
    activos.viaje = true
    await armarTareaGps()
    expect(loc.startLocationUpdatesAsync).not.toHaveBeenCalled()
  })

  it('dos rearmados a la vez van uno después del otro: la tarea queda andando', async () => {
    activos.viaje = activos.jornada = true
    andando = true
    await Promise.all([armarTareaGps({ reiniciar: true }), armarTareaGps({ reiniciar: true })])
    expect(andando).toBe(true)
  })

  it('cada lectura llega a los dos, y la falla de uno no deja al otro sin ella', async () => {
    activos.viaje = activos.jornada = true
    ;(viaje.alRecibir as jest.Mock).mockRejectedValueOnce(new Error('x'))
    await alRecibirLecturas({ data: { locations: [lectura] }, error: null })
    expect(viaje.alRecibir).toHaveBeenCalledWith([lectura])
    expect(jornada.alRecibir).toHaveBeenCalledWith([lectura])
  })

  it('una lectura sin nadie que la use frena la tarea', async () => {
    andando = true
    await alRecibirLecturas({ data: { locations: [lectura] }, error: null })
    expect(loc.stopLocationUpdatesAsync).toHaveBeenCalledTimes(1)
  })

  it('nunca escribe coordenadas en el log', async () => {
    const warn = jest.spyOn(logger, 'warn').mockImplementation(() => {})
    activos.viaje = true
    ;(viaje.alRecibir as jest.Mock).mockRejectedValueOnce(new Error('falla'))
    await alRecibirLecturas({ data: { locations: [lectura] }, error: null })
    expect(warn).toHaveBeenCalled()
    expect(JSON.stringify(warn.mock.calls)).not.toMatch(/34\.12|58\.65/)
    expect(storage.getString('gps-viaje:activo')).toBeUndefined()
  })
})

describe('precisión según la ubicación por red del teléfono', () => {
  const precision = () => loc.startLocationUpdatesAsync.mock.calls.at(-1)?.[1]?.accuracy

  it.each([
    ['apagada usa el chip GPS', false, 4],
    ['prendida sigue balanceada', true, 3],
    ['sin dato (iOS) sigue balanceada', undefined, 3],
  ])('%s', async (_caso, networkAvailable, esperada) => {
    loc.getProviderStatusAsync.mockResolvedValue(red(networkAvailable))
    activos.jornada = true
    await armarTareaGps()
    expect(precision()).toBe(esperada)
  })

  it('si no se puede preguntar, arranca igual balanceada', async () => {
    loc.getProviderStatusAsync.mockRejectedValue(new Error('sin proveedor'))
    activos.jornada = true
    await expect(armarTareaGps()).resolves.toBe(true)
    expect(precision()).toBe(3)
  })
})
