import { Alert, BackHandler } from 'react-native'
import { router } from 'expo-router'
import { act, renderHook } from '@testing-library/react-native'

let mockAlBloquear: ((o: { data: { action: unknown }; repeat: () => void }) => void) | null = null
let mockPrevenir: boolean | null = null
let mockFoco = 0
jest.mock('expo-router/react-navigation', () => ({
  usePreventRemove: (prevenir: boolean, cb: typeof mockAlBloquear) => { mockPrevenir = prevenir; mockAlBloquear = cb; return jest.fn() },
  useFocusEffect: (cb: () => void | (() => void)) => require('react').useEffect(cb, [cb, mockFoco]),
}))
jest.mock('expo-router', () => ({ router: { back: jest.fn() } }))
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

describe('el atrás de Android y la flecha con una operación abierta (S2)', () => {
  let alerta: jest.SpyInstance
  let oyentes: Array<() => boolean>
  /** El atrás de Android: manda el último oyente que lo atiende, como el sistema. */
  const atrasDeAndroid = () => [...oyentes].reverse().some((f) => f())
  beforeEach(() => {
    jest.clearAllMocks()
    oyentes = []
    jest.spyOn(BackHandler, 'addEventListener').mockImplementation((_e, f) => { const g = f as () => boolean; oyentes.push(g); return { remove: () => { oyentes = oyentes.filter((x) => x !== g) } } })
    alerta = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined)
  })
  afterEach(() => jest.restoreAllMocks())

  it('con datos, el atrás de Android pregunta «¿Querés guardar antes de salir?» aunque el navegador no avise', () => {
    montar(true)
    act(() => { atrasDeAndroid() })
    expect(alerta).toHaveBeenCalledTimes(1)
    expect(alerta.mock.calls[0][0]).toBe('¿Querés guardar antes de salir?')
    expect(router.back).not.toHaveBeenCalled()
  })

  it('Guardar deja el borrador y sale', async () => {
    montar(true)
    act(() => { atrasDeAndroid() })
    await act(async () => { botones(alerta).Guardar.onPress() })
    expect(guardar).toHaveBeenCalledTimes(1)
    expect(router.back).toHaveBeenCalledTimes(1)
  })

  it('Seguir editando se queda', async () => {
    montar(true)
    act(() => { atrasDeAndroid() })
    await act(async () => { botones(alerta)['Seguir editando'].onPress() })
    expect(router.back).not.toHaveBeenCalled()
    expect(guardar).not.toHaveBeenCalled()
  })

  it('sin datos el atrás de Android no se intercepta', () => {
    montar(false)
    expect(atrasDeAndroid()).toBe(false)
    expect(alerta).not.toHaveBeenCalled()
    expect(router.back).not.toHaveBeenCalled()
  })

  it('un paso atrás dentro de la pantalla no pregunta; el que sale, sí', () => {
    let dentro = true
    renderHook(() => useCambiosSinGuardar(null, { hayDatos: true, borrador: { guardar, descartar }, atrasInterno: () => dentro }))
    act(() => { atrasDeAndroid() })
    expect(alerta).not.toHaveBeenCalled()
    dentro = false
    act(() => { atrasDeAndroid() })
    expect(alerta).toHaveBeenCalledTimes(1)
  })

  it('sin datos, un paso atrás dentro de la pantalla lo atiende atrasInterno: no sale ni pregunta', () => {
    const atrasInterno = jest.fn(() => true)
    renderHook(() => useCambiosSinGuardar(null, { hayDatos: false, borrador: { guardar, descartar }, atrasInterno }))
    let atendido = false
    act(() => { atendido = atrasDeAndroid() })
    expect(atendido).toBe(true)
    expect(atrasInterno).toHaveBeenCalledTimes(1)
    expect(router.back).not.toHaveBeenCalled()
    expect(alerta).not.toHaveBeenCalled()
  })

  it('sin datos y sin paso atrás interno, el atrás de Android no se intercepta ni pregunta', () => {
    const atrasInterno = jest.fn(() => false)
    renderHook(() => useCambiosSinGuardar(null, { hayDatos: false, borrador: { guardar, descartar }, atrasInterno }))
    let atendido = true
    act(() => { atendido = atrasDeAndroid() })
    expect(atendido).toBe(false)
    expect(atrasInterno).toHaveBeenCalledTimes(1)
    expect(alerta).not.toHaveBeenCalled()
    expect(router.back).not.toHaveBeenCalled()
  })

  it('la flecha de la barra pregunta con datos y, tras Descartar, ejecuta la salida', async () => {
    const { result } = montar(true)
    const alSalir = jest.fn()
    act(() => { result.current.atras(alSalir) })
    expect(alerta.mock.calls[0][0]).toBe('¿Querés guardar antes de salir?')
    expect(alSalir).not.toHaveBeenCalled()
    await act(async () => { botones(alerta).Descartar.onPress() })
    expect(alSalir).toHaveBeenCalledTimes(1)
  })

  it('la flecha sin datos sale directo', () => {
    const { result } = montar(false)
    const alSalir = jest.fn()
    act(() => { result.current.atras(alSalir) })
    expect(alerta).not.toHaveBeenCalled()
    expect(alSalir).toHaveBeenCalledTimes(1)
  })

  it('un formulario sin borrador sigue con el aviso «Salir sin guardar» y no toma el atrás de Android', () => {
    renderHook(() => useCambiosSinGuardar('x', { hayDatos: true }))
    expect(atrasDeAndroid()).toBe(false)
    mockAlBloquear!({ data: { action: {} }, repeat: jest.fn() })
    expect(alerta.mock.calls[0][0]).toBe('Salir sin guardar')
    expect(alerta.mock.calls[0][2].map((b: { text: string }) => b.text)).toEqual(['Seguir editando', 'Salir'])
  })
})

describe('volver a abrir una operación guardada que sigue montada en el cajón (S2)', () => {
  let alerta: jest.SpyInstance
  beforeEach(() => { jest.clearAllMocks(); mockFoco = 0; alerta = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined) })
  afterEach(() => jest.restoreAllMocks())
  /** Pierde y recupera el foco sin desmontar: la misma instancia, como al cambiar de sección del cajón. */
  const reenfocar = (r: { rerender: (p: { d: boolean }) => void }) => act(() => { mockFoco += 1; r.rerender({ d: true }) })

  it('tras Guardar, al volver a abrirla sin tocar nada, salir vuelve a preguntar', async () => {
    const r = montar(true)
    mockAlBloquear!({ data: { action: {} }, repeat: jest.fn() })
    await act(async () => { botones(alerta).Guardar.onPress() })
    expect(mockPrevenir).toBe(false)
    reenfocar(r)
    expect(mockPrevenir).toBe(true)
    alerta.mockClear()
    mockAlBloquear!({ data: { action: {} }, repeat: jest.fn() })
    expect(alerta.mock.calls[0][0]).toBe('¿Querés guardar antes de salir?')
  })

  it('tras soltar() con la operación registrada, sin cambiar de foco, no pregunta', () => {
    const r = montar(true)
    act(() => { r.result.current.soltar() })
    r.rerender({ d: true })
    expect(mockPrevenir).toBe(false)
  })
})
