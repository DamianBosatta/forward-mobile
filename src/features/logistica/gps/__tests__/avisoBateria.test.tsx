import { act, renderHook } from '@testing-library/react-native'
import { Linking, Platform } from 'react-native'
import { useRegistroGps } from '../useRegistroGps'
import { comenzarRegistroGps } from '../registroGps'
import { storage } from '@/core/utils/storage'

jest.mock('expo-router/react-navigation', () => ({ useFocusEffect: jest.fn() }))
jest.mock('../registroGps', () => ({
  comenzarRegistroGps: jest.fn(),
  aceptarPermisoGps: jest.fn(),
  rechazarPermisoGps: jest.fn(),
  pedirEncenderUbicacion: jest.fn().mockResolvedValue(undefined),
}))

const comenzar = comenzarRegistroGps as jest.Mock
const flush = () => act(async () => { await new Promise((r) => setImmediate(r)) })
const original = Platform.OS
const montar = () => renderHook(() => useRegistroGps('h1', 'u1', true))

beforeEach(() => {
  jest.clearAllMocks()
  storage.clearAll()
  comenzar.mockResolvedValue('registrando')
  jest.spyOn(Linking, 'openSettings').mockResolvedValue(undefined)
})
afterEach(() => { Platform.OS = original })

describe('aviso de batería al empezar el viaje', () => {
  it('Android, primer viaje: se muestra', async () => {
    Platform.OS = 'android'
    const { result } = montar()
    await flush()
    expect(result.current.avisoBateria).toBe(true)
    expect(comenzar).toHaveBeenCalledTimes(1)
  })

  it('"Abrir ajustes" abre los ajustes de la app y no vuelve a salir', async () => {
    Platform.OS = 'android'
    const { result, unmount } = montar()
    await flush()
    act(() => { result.current.abrirAjustesDeBateria() })
    expect(Linking.openSettings).toHaveBeenCalledTimes(1)
    expect(result.current.avisoBateria).toBe(false)
    unmount()
    const otra = montar()
    await flush()
    expect(otra.result.current.avisoBateria).toBe(false)
  })

  it('"Ahora no" tampoco vuelve a salir y no abre ajustes', async () => {
    Platform.OS = 'android'
    const { result, unmount } = montar()
    await flush()
    act(() => { result.current.descartarAvisoBateria() })
    expect(result.current.avisoBateria).toBe(false)
    expect(Linking.openSettings).not.toHaveBeenCalled()
    unmount()
    const otra = montar()
    await flush()
    expect(otra.result.current.avisoBateria).toBe(false)
  })

  it('iOS: nunca se muestra', async () => {
    Platform.OS = 'ios'
    const { result } = montar()
    await flush()
    expect(result.current.avisoBateria).toBe(false)
  })

  it('si el GPS no registra (sin permiso), no se muestra todavía', async () => {
    Platform.OS = 'android'
    comenzar.mockResolvedValue('sinPermiso')
    const { result } = montar()
    await flush()
    expect(result.current.avisoBateria).toBe(false)
    expect(result.current.sinUbicacion).toBe(true)
  })
})
