import { Alert } from 'react-native'
import { act, renderHook } from '@testing-library/react-native'

let mockAlBloquear: ((o: { data: { action: unknown }; repeat: () => void }) => void) | null = null
let mockPrevenir: boolean | null = null
jest.mock('expo-router/react-navigation', () => ({
  usePreventRemove: (prevenir: boolean, cb: typeof mockAlBloquear) => { mockPrevenir = prevenir; mockAlBloquear = cb; return jest.fn() },
}))
jest.unmock('@/core/hooks/useCambiosSinGuardar')
import { useCambiosSinGuardar } from '../useCambiosSinGuardar'
import { puedeIrA } from '@/core/borradores/salidaConTrabajo'

const guardar = jest.fn(async () => undefined)
const descartar = jest.fn(async () => undefined)
const montar = (hayDatos: boolean, ruta?: string) =>
  renderHook((p: { d: boolean }) => useCambiosSinGuardar(null, { hayDatos: p.d, borrador: { guardar, descartar }, ruta }), { initialProps: { d: hayDatos } })
const botones = (alerta: jest.SpyInstance) => Object.fromEntries(alerta.mock.calls[0][2]!.map((b: { text: string }) => [b.text, b])) as Record<string, { onPress: () => void }>

describe('salir de una operación con borrador (S2)', () => {
  let alerta: jest.SpyInstance
  beforeEach(() => { jest.clearAllMocks(); mockAlBloquear = null; alerta = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined) })

  it('con datos cargados, salir pregunta siempre «¿Querés guardar antes de salir?» con Guardar, Descartar y Seguir editando', () => {
    montar(true)
    expect(mockPrevenir).toBe(true)
    mockAlBloquear!({ data: { action: {} }, repeat: jest.fn() })
    expect(alerta.mock.calls[0][0]).toBe('¿Querés guardar antes de salir?')
    expect(alerta.mock.calls[0][2].map((b: { text: string }) => b.text)).toEqual(['Seguir editando', 'Descartar', 'Guardar'])
  })

  it('una pantalla vacía sale sin preguntar', () => {
    montar(false)
    expect(mockPrevenir).toBe(false)
  })

  it('Guardar deja el borrador y sale', async () => {
    montar(true)
    const repeat = jest.fn()
    mockAlBloquear!({ data: { action: {} }, repeat })
    await act(async () => { botones(alerta).Guardar.onPress() })
    expect(guardar).toHaveBeenCalledTimes(1)
    expect(descartar).not.toHaveBeenCalled()
    expect(repeat).toHaveBeenCalledTimes(1)
  })

  it('Descartar borra el borrador y sale', async () => {
    montar(true)
    const repeat = jest.fn()
    mockAlBloquear!({ data: { action: {} }, repeat })
    await act(async () => { botones(alerta).Descartar.onPress() })
    expect(descartar).toHaveBeenCalledTimes(1)
    expect(repeat).toHaveBeenCalledTimes(1)
  })

  it('Seguir editando se queda y no toca el borrador', async () => {
    montar(true)
    const repeat = jest.fn()
    mockAlBloquear!({ data: { action: {} }, repeat })
    await act(async () => { botones(alerta)['Seguir editando'].onPress() })
    expect(repeat).not.toHaveBeenCalled()
    expect(guardar).not.toHaveBeenCalled()
    expect(descartar).not.toHaveBeenCalled()
  })

  it('si no se pudo guardar, la pantalla se queda (no se pierde lo cargado)', async () => {
    guardar.mockRejectedValueOnce(new Error('sin red'))
    montar(true)
    const repeat = jest.fn()
    mockAlBloquear!({ data: { action: {} }, repeat })
    await act(async () => { botones(alerta).Guardar.onPress() })
    expect(repeat).not.toHaveBeenCalled()
  })
})

describe('cambiar de sección desde el menú o la barra con una operación abierta (S2)', () => {
  let alerta: jest.SpyInstance
  beforeEach(() => { jest.clearAllMocks(); alerta = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined) })

  it('sin pantallas con trabajo se va directo', async () => {
    await expect(puedeIrA('/(tabs)/socios')).resolves.toBe(true)
    expect(alerta).not.toHaveBeenCalled()
  })

  it('con una operación a medias pregunta, y Seguir editando cancela el viaje', async () => {
    montar(true, '/(tabs)/ventas/nueva')
    const ir = puedeIrA('/(tabs)/socios')
    expect(alerta.mock.calls[0][0]).toBe('¿Querés guardar antes de salir?')
    await act(async () => { alerta.mock.calls[0][2].find((b: { text: string }) => b.text === 'Seguir editando').onPress() })
    await expect(ir).resolves.toBe(false)
  })

  it('Guardar guarda y deja ir; después no vuelve a preguntar por la misma pantalla', async () => {
    montar(true, '/(tabs)/ventas/nueva')
    const ir = puedeIrA('/(tabs)/socios')
    await act(async () => { alerta.mock.calls[0][2].find((b: { text: string }) => b.text === 'Guardar').onPress() })
    await expect(ir).resolves.toBe(true)
    expect(guardar).toHaveBeenCalledTimes(1)
    alerta.mockClear()
    await expect(puedeIrA('/(tabs)/cuentas')).resolves.toBe(true)
    expect(alerta).not.toHaveBeenCalled()
  })

  it('ir a la misma pantalla no pregunta', async () => {
    montar(true, '/(tabs)/ventas/nueva')
    await expect(puedeIrA('/(tabs)/ventas/nueva?clienteId=1')).resolves.toBe(true)
    expect(alerta).not.toHaveBeenCalled()
  })

  it('una pantalla vacía no queda anotada', async () => {
    montar(false, '/(tabs)/ventas/nueva')
    await expect(puedeIrA('/(tabs)/socios')).resolves.toBe(true)
    expect(alerta).not.toHaveBeenCalled()
  })
})
