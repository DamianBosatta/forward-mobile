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

describe('useRegistroGps: the notice never promises a registration that cannot happen', () => {
  const aceptar = aceptarPermisoGps as jest.Mock
  const diferido = <T,>() => {
    let resolver: (v: T) => void = () => {}
    const promesa = new Promise<T>((r) => { resolver = r })
    return { promesa, resolver }
  }
  const montarViaje = () => renderHook(
    (p: { hoja: string; enCurso: boolean }) => useRegistroGps(p.hoja, 'u1', p.enCurso),
    { initialProps: { hoja: 'h1', enCurso: true } },
  )

  beforeEach(() => {
    comenzar.mockReset().mockResolvedValue('preguntar')
    aceptar.mockReset().mockResolvedValue('sinPermiso')
    denegado.mockReset().mockResolvedValue(true)
  })

  it.each([
    ['before', 'sinPermiso'],
    ['after', 'sinPermiso'],
    ['before', 'preguntar'],
    ['after', 'preguntar'],
  ] as const)('an attempt on return to the app, resolving %s the answer with %s, keeps the denial of this trip', async (cuando, resultado) => {
    const pedido = diferido<string>()
    const regreso = diferido<string>()
    aceptar.mockReturnValue(pedido.promesa)
    const { result } = await montarViaje()
    await flush()
    comenzar.mockReturnValueOnce(regreso.promesa)
    let contestando: Promise<void> = Promise.resolve()
    await act(async () => {
      contestando = result.current.aceptar()
      cambioDeEstado!('active')
    })
    if (cuando === 'before') await act(async () => { regreso.resolver(resultado) })
    await act(async () => { pedido.resolver('sinPermiso'); await contestando })
    if (cuando === 'after') await act(async () => { regreso.resolver(resultado) })
    await flush()
    expect(result.current.permisoDenegado).toBe('denegadoEnEsteViaje')
    expect(result.current.sinUbicacion).toBe(true)
  })

  it.each(['sinPermiso', 'omitido'])('a later attempt answering %s keeps the denial of this trip', async (resultado) => {
    const { result } = await montarViaje()
    await flush()
    await act(async () => { await result.current.aceptar() })
    comenzar.mockResolvedValue(resultado)
    await act(async () => { await result.current.reintentar() })
    expect(result.current.permisoDenegado).toBe('denegadoEnEsteViaje')
  })

  it('"Ahora no" after a denied notice drops it, also against an attempt still in flight', async () => {
    comenzar.mockResolvedValue('sinPermiso')
    const { result } = await montarViaje()
    await flush()
    expect(result.current.permisoDenegado).toBe('denegado')
    const enVuelo = diferido<string>()
    comenzar.mockReturnValueOnce(enVuelo.promesa)
    await act(async () => { cambioDeEstado!('active') })
    await act(async () => { result.current.rechazar() })
    await act(async () => { enVuelo.resolver('sinPermiso') })
    await flush()
    expect(result.current.sinUbicacion).toBe(false)
    expect(result.current.permisoDenegado).toBeNull()
  })

  it.each(['sinPermiso', 'sinServicio'])('a trip that stops being recorded (omitido) drops the %s notice', async (resultado) => {
    comenzar.mockResolvedValue(resultado)
    const { result } = await montarViaje()
    await flush()
    expect(result.current.sinUbicacion).toBe(true)
    comenzar.mockResolvedValue('omitido')
    await act(async () => { await result.current.reintentar() })
    expect(result.current.sinUbicacion).toBe(false)
    expect(result.current.permisoDenegado).toBeNull()
  })

  it('denied, then granted in the settings: the return to the app clears the notice', async () => {
    comenzar.mockResolvedValue('sinPermiso')
    const { result } = await montarViaje()
    await flush()
    comenzar.mockResolvedValue('registrando')
    await act(async () => { cambioDeEstado!('active') })
    await flush()
    expect(result.current.sinUbicacion).toBe(false)
    expect(result.current.permisoDenegado).toBeNull()
  })

  it('the notice of one trip does not show for another', async () => {
    const h = await montarViaje()
    await flush()
    await act(async () => { await h.result.current.aceptar() })
    await act(async () => { h.rerender({ hoja: 'h2', enCurso: false }) })
    expect(h.result.current.sinUbicacion).toBe(false)
    expect(h.result.current.permisoDenegado).toBeNull()
  })

  it('an older attempt resolving late does not overwrite a newer result', async () => {
    const lectura = diferido<boolean>()
    comenzar.mockReset().mockResolvedValueOnce('sinPermiso').mockResolvedValue('registrando')
    denegado.mockReturnValueOnce(lectura.promesa)
    const { result } = await montarViaje()
    await flush()
    await act(async () => { await result.current.reintentar() })
    await act(async () => { lectura.resolver(false) })
    await flush()
    expect(result.current.sinUbicacion).toBe(false)
  })

  it('a system request that failed is not reported as the driver saying no', async () => {
    aceptar.mockResolvedValue('pedidoFallido')
    const { result } = await montarViaje()
    await flush()
    await act(async () => { await result.current.aceptar() })
    expect(result.current.sinUbicacion).toBe(true)
    expect(result.current.permisoDenegado).toBe('pedidoFallido')
  })
})

describe('useRegistroGps: the question belongs to its trip', () => {
  beforeEach(() => { comenzar.mockReset().mockResolvedValue('preguntar') })
  const montarViaje = () => renderHook((p: { hoja: string }) => useRegistroGps(p.hoja, 'u1', true), { initialProps: { hoja: 'h1' } })

  it('the next trip on the same console is asked again', async () => {
    const h = await montarViaje()
    await flush()
    await act(async () => { h.result.current.rechazar() })
    await act(async () => { h.rerender({ hoja: 'h2' }) })
    await flush()
    expect(h.result.current.preguntar).toBe(true)
  })

  it('an unanswered question of one trip does not stay open on another', async () => {
    const h = await montarViaje()
    await flush()
    expect(h.result.current.preguntar).toBe(true)
    comenzar.mockResolvedValue('omitido')
    await act(async () => { h.rerender({ hoja: 'h2' }) })
    await flush()
    expect(h.result.current.preguntar).toBe(false)
  })
})
