import * as Location from 'expo-location'
import { logger } from '@/core/utils/logger'
import { storage } from '@/core/utils/storage'
import {
  TAREA_GPS, alRecibirLecturas, armarTareaGps, frenarTareaGps, registrarConsumidorGps, soltarTareaGps, type ConsumidorGps,
} from '../tareaCompartida'

jest.mock('expo-location', () => ({
  Accuracy: { Balanced: 3 },
  startLocationUpdatesAsync: jest.fn(),
  stopLocationUpdatesAsync: jest.fn(),
  hasStartedLocationUpdatesAsync: jest.fn(),
}))
jest.mock('expo-task-manager', () => ({ defineTask: jest.fn() }))
const loc = Location as jest.Mocked<typeof Location>

const activos = { viaje: false, jornada: false }
const consumidor = (nombre: 'viaje' | 'jornada', orden: number): ConsumidorGps => ({
  nombre, orden,
  aviso: { notificationTitle: `aviso ${nombre}`, notificationBody: 'cuerpo' },
  activo: () => activos[nombre],
  alRecibir: jest.fn(async () => {}),
})
const viaje = consumidor('viaje', 1)
const jornada = consumidor('jornada', 2)
const lectura = { timestamp: 1, coords: { latitude: -34.123456, longitude: -58.654321 } } as Location.LocationObject
let andando = false
const avisos = () => loc.startLocationUpdatesAsync.mock.calls.map(([, o]) => o?.foregroundService?.notificationTitle)

beforeEach(async () => {
  registrarConsumidorGps(jornada)
  registrarConsumidorGps(viaje)
  loc.hasStartedLocationUpdatesAsync.mockImplementation(async () => andando)
  loc.startLocationUpdatesAsync.mockImplementation(async () => { andando = true })
  loc.stopLocationUpdatesAsync.mockImplementation(async () => { andando = false })
  activos.viaje = activos.jornada = false
  andando = true
  await frenarTareaGps()
  jest.clearAllMocks()
})

describe('una tarea de GPS para el viaje y la jornada (D5)', () => {
  it('con los dos a la vez hay una sola tarea, una lectura por minuto y manda el aviso del viaje', async () => {
    activos.jornada = true
    await armarTareaGps()
    activos.viaje = true
    await armarTareaGps()
    expect(avisos()).toEqual(['aviso jornada', 'aviso viaje'])
    for (const [nombre, o] of loc.startLocationUpdatesAsync.mock.calls) {
      expect(nombre).toBe(TAREA_GPS)
      expect(o).toMatchObject({ timeInterval: 60_000, accuracy: 3, distanceInterval: 0 })
    }
    expect(loc.stopLocationUpdatesAsync).not.toHaveBeenCalled()
  })

  it('iniciar la jornada con un viaje en curso no toca la tarea del viaje', async () => {
    activos.viaje = true
    await armarTareaGps()
    activos.jornada = true
    await armarTareaGps()
    expect(loc.startLocationUpdatesAsync).toHaveBeenCalledTimes(1)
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

  it('en segundo plano Android no deja cambiar el aviso: la tarea del que queda sigue andando', async () => {
    activos.viaje = activos.jornada = true
    await armarTareaGps()
    loc.startLocationUpdatesAsync.mockRejectedValueOnce(new Error('ForegroundServiceStartNotAllowed'))
    activos.viaje = false
    await expect(soltarTareaGps()).resolves.toBeUndefined()
    expect(loc.stopLocationUpdatesAsync).not.toHaveBeenCalled()
    // De vuelta en primer plano, el siguiente intento lo cambia.
    await armarTareaGps()
    expect(avisos().at(-1)).toBe('aviso jornada')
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
