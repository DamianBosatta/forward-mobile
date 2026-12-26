import { act, renderHook } from '@testing-library/react-native'
import { AppState } from 'react-native'
import { useRegistroGps } from '../useRegistroGps'
import { aceptarPermisoGps, comenzarRegistroGps, pedirEncenderUbicacion, rechazarPermisoGps } from '../registroGps'
import { permisoDeLaAppDenegado } from '../permisosGps'

let mockEnfocar: (() => void | (() => void)) | null = null
jest.mock('expo-router/react-navigation', () => ({
  useFocusEffect: (cb: () => void | (() => void)) => { mockEnfocar = cb },
}))
jest.mock('../registroGps', () => ({
  comenzarRegistroGps: jest.fn(),
  aceptarPermisoGps: jest.fn(),
  rechazarPermisoGps: jest.fn(),
  pedirEncenderUbicacion: jest.fn().mockResolvedValue(undefined),
}))

jest.mock('../permisosGps', () => ({ permisoDeLaAppDenegado: jest.fn() }))

const comenzar = comenzarRegistroGps as jest.Mock
const denegado = permisoDeLaAppDenegado as jest.Mock
const flush = () => act(async () => { await new Promise((r) => setImmediate(r)) })
let cambioDeEstado: ((s: string) => void) | null = null
let bajaAppState: jest.Mock

beforeEach(() => {
  jest.clearAllMocks()
  mockEnfocar = null
  cambioDeEstado = null
  bajaAppState = jest.fn()
  jest.spyOn(AppState, 'addEventListener').mockImplementation(((_: string, cb: (s: string) => void) => {
    cambioDeEstado = cb
    return { remove: bajaAppState }
  }) as never)
  comenzar.mockResolvedValue('registrando')
})

const montar = (enCurso = true) => renderHook(() => useRegistroGps('h1', 'u1', enCurso))

describe('useRegistroGps', () => {
  it('previo: al abrir un viaje en curso arranca una vez, sin reiniciar nada más que en el primer intento', async () => {
    montar()
    await flush()
    expect(comenzar).toHaveBeenCalledTimes(1)
    expect(comenzar).toHaveBeenCalledWith('h1', 'u1', { reiniciar: true })
  })

  it('S3: solo el primer intento del proceso reinicia la tarea; los siguientes no', async () => {
    const { result } = montar()
    await flush()
    await act(async () => { await result.current.reintentar() })
    expect(comenzar).toHaveBeenLastCalledWith('h1', 'u1', { reiniciar: false })
  })

  it('S1: reintentar vuelve a intentar arrancar', async () => {
    const { result } = montar()
    await flush()
    comenzar.mockClear()
    await act(async () => { await result.current.reintentar() })
    expect(comenzar).toHaveBeenCalledTimes(1)
  })

  it('S2: al volver el foco a la pantalla reintenta; el primer foco no', async () => {
    montar()
    await flush()
    comenzar.mockClear()
    mockEnfocar!()
    await flush()
    expect(comenzar).not.toHaveBeenCalled()
    mockEnfocar!()
    await flush()
    expect(comenzar).toHaveBeenCalledTimes(1)
  })

  it('S2: al volver la app a primer plano reintenta; en segundo plano no', async () => {
    montar()
    await flush()
    comenzar.mockClear()
    cambioDeEstado!('background')
    await flush()
    expect(comenzar).not.toHaveBeenCalled()
    cambioDeEstado!('active')
    await flush()
    expect(comenzar).toHaveBeenCalledTimes(1)
  })

  it('sin viaje en curso no intenta nada', async () => {
    const { result } = montar(false)
    await flush()
    mockEnfocar?.(); mockEnfocar?.()
    await act(async () => { await result.current.reintentar() })
    cambioDeEstado?.('active')
    await flush()
    expect(comenzar).not.toHaveBeenCalled()
  })

  it('S4: sinPermiso muestra el aviso y un reintento que registra lo oculta', async () => {
    comenzar.mockResolvedValue('sinPermiso')
    const { result } = montar()
    await flush()
    expect(result.current.sinUbicacion).toBe(true)
    comenzar.mockResolvedValue('registrando')
    await act(async () => { await result.current.reintentar() })
    expect(result.current.sinUbicacion).toBe(false)
  })

  it('S3: si el primer intento no registró (sin permiso), el reinicio sigue pendiente', async () => {
    comenzar.mockResolvedValueOnce('sinPermiso')
    const { result } = montar()
    await flush()
    await act(async () => { await result.current.reintentar() })
    expect(comenzar).toHaveBeenLastCalledWith('h1', 'u1', { reiniciar: true })
  })

  it('ubicación apagada (sinServicio): muestra el aviso y todo reintento reinicia hasta que uno registre', async () => {
    comenzar.mockResolvedValue('sinServicio')
    const { result } = montar()
    await flush()
    expect(result.current.sinUbicacion).toBe(true)
    await act(async () => { await result.current.reintentar() })
    expect(comenzar).toHaveBeenLastCalledWith('h1', 'u1', { reiniciar: true })
    mockEnfocar!(); mockEnfocar!()
    await flush()
    cambioDeEstado!('active')
    await flush()
    expect(comenzar).toHaveBeenLastCalledWith('h1', 'u1', { reiniciar: true })
    comenzar.mockResolvedValue('registrando')
    await act(async () => { await result.current.reintentar() })
    expect(comenzar).toHaveBeenLastCalledWith('h1', 'u1', { reiniciar: true })
    expect(result.current.sinUbicacion).toBe(false)
    await act(async () => { await result.current.reintentar() })
    expect(comenzar).toHaveBeenLastCalledWith('h1', 'u1', { reiniciar: false })
  })

  it('"Reintentar" del aviso ofrece prender la ubicación y después reintenta', async () => {
    const { result } = montar()
    await flush()
    comenzar.mockClear()
    await act(async () => { await result.current.reintentarConDialogo() })
    expect(pedirEncenderUbicacion).toHaveBeenCalledTimes(1)
    expect(comenzar).toHaveBeenCalledTimes(1)
  })

  it('reintentar a secas (refresco, foco) no abre el diálogo del sistema', async () => {
    const { result } = montar()
    await flush()
    await act(async () => { await result.current.reintentar() })
    expect(pedirEncenderUbicacion).not.toHaveBeenCalled()
  })

  it('previo: "Ahora no" no vuelve a preguntar ni muestra aviso', async () => {
    comenzar.mockResolvedValue('omitido')
    const { result } = montar()
    await flush()
    await act(async () => { await result.current.reintentar() })
    expect(result.current.preguntar).toBe(false)
    expect(result.current.sinUbicacion).toBe(false)
    expect(aceptarPermisoGps).not.toHaveBeenCalled()
    expect(rechazarPermisoGps).not.toHaveBeenCalled()
  })

  it('previo: contestada la pregunta, un reintento no la reabre', async () => {
    comenzar.mockResolvedValue('preguntar')
    const { result } = montar()
    await flush()
    expect(result.current.preguntar).toBe(true)
    act(() => result.current.rechazar())
    await act(async () => { await result.current.reintentar() })
    expect(result.current.preguntar).toBe(false)
  })
})

describe('useRegistroGps: why nothing is recorded', () => {
  it.each([
    ['sinPermiso', true, 'denegado'],
    // A native failure also answers sinPermiso: without a denied permission it is not reported as one.
    ['sinPermiso', false, null],
    ['sinServicio', false, null],
  ] as const)('%s with the permission denied=%s gives %s', async (resultado, sinPermiso, esperado) => {
    comenzar.mockResolvedValue(resultado)
    denegado.mockResolvedValue(sinPermiso)
    const { result } = montar()
    await flush()
    expect(result.current.sinUbicacion).toBe(true)
    expect(result.current.permisoDenegado).toBe(esperado)
  })

  it('saying no to the system request leaves this trip out of the record', async () => {
    comenzar.mockResolvedValue('preguntar')
    ;(aceptarPermisoGps as jest.Mock).mockResolvedValue('sinPermiso')
    denegado.mockResolvedValue(true)
    const { result } = montar()
    await flush()
    await act(async () => { await result.current.aceptar() })
    expect(result.current.permisoDenegado).toBe('denegadoEnEsteViaje')
  })
})
