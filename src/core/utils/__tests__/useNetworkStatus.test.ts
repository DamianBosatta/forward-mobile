import { act, renderHook } from '@testing-library/react-native'
import { onlineManager } from '@tanstack/react-query'
import { API_URL } from '@/core/api/client'
import { reintentarConexionAhora, useNetworkStatus } from '../useNetworkStatus'

type Estado = { isConnected: boolean | null; isInternetReachable: boolean | null }
let emitir: (e: Estado) => void = () => {}
jest.mock('@react-native-community/netinfo', () => ({
  __esModule: true,
  default: { addEventListener: (cb: (e: Estado) => void) => { emitir = cb; return () => {} } },
}))

beforeEach(() => { onlineManager.setOnline(true) })

describe('useNetworkStatus', () => {
  // RED-03: alcanzabilidad desconocida (null, lo normal recién arrancada la app) no es "sin red".
  it('por defecto, alcanzabilidad desconocida (null) cuenta como con red y deja el OnlineManager en línea', () => {
    const { result } = renderHook(() => useNetworkStatus())
    act(() => emitir({ isConnected: false, isInternetReachable: false }))
    act(() => emitir({ isConnected: true, isInternetReachable: null }))
    expect(result.current.isConnected).toBe(true)
    expect(onlineManager.isOnline()).toBe(true)
  })

  it('por defecto, un false afirmado es sin red y apaga el OnlineManager', () => {
    const { result } = renderHook(() => useNetworkStatus())
    act(() => emitir({ isConnected: true, isInternetReachable: false }))
    expect(result.current.isConnected).toBe(false)
    expect(onlineManager.isOnline()).toBe(false)
    act(() => emitir({ isConnected: true, isInternetReachable: true }))
    act(() => emitir({ isConnected: false, isInternetReachable: null }))
    expect(result.current.isConnected).toBe(false)
    expect(onlineManager.isOnline()).toBe(false)
  })

  it('por defecto, con alcanzabilidad confirmada (true) hay red y el OnlineManager vuelve a estar en línea', () => {
    const { result } = renderHook(() => useNetworkStatus())
    act(() => emitir({ isConnected: false, isInternetReachable: false }))
    act(() => emitir({ isConnected: true, isInternetReachable: true }))
    expect(result.current.isConnected).toBe(true)
    expect(onlineManager.isOnline()).toBe(true)
  })

  it('con desconocidoCuentaComoSinRed=false, null no es sin red; solo un false afirmado lo es', () => {
    const { result } = renderHook(() => useNetworkStatus({ desconocidoCuentaComoSinRed: false }))
    act(() => emitir({ isConnected: true, isInternetReachable: null }))
    expect(result.current.isConnected).toBe(true)
    act(() => emitir({ isConnected: true, isInternetReachable: false }))
    expect(result.current.isConnected).toBe(false)
    act(() => emitir({ isConnected: false, isInternetReachable: null }))
    expect(result.current.isConnected).toBe(false)
  })

  it('con desconocidoCuentaComoSinRed=false no toca el OnlineManager (de eso se ocupa el aviso global)', () => {
    renderHook(() => useNetworkStatus({ desconocidoCuentaComoSinRed: false }))
    act(() => emitir({ isConnected: false, isInternetReachable: false }))
    expect(onlineManager.isOnline()).toBe(true)
  })
})

/**
 * MR-07 (audit 10): when NetInfo wrongly says "no internet" (a warehouse wifi that blocks NetInfo's test site), the
 * actions waiting for signal must not stay paused with no way to force them. Rule (mobile-red.md, MR-07): "ofrecer
 * 'Reintentar ahora' en el aviso de sin conexión". The retry asks our own API (`/health`), never a third-party site.
 */
describe('reintentarConexionAhora (MR-07)', () => {
  const respuesta = (status: number, cuerpo: string) => ({ ok: status >= 200 && status < 300, status, text: () => Promise.resolve(cuerpo) })
  let fetchOriginal: typeof global.fetch
  const mockFetch = jest.fn()
  beforeEach(() => {
    fetchOriginal = global.fetch
    global.fetch = mockFetch as unknown as typeof global.fetch
    mockFetch.mockReset()
  })
  afterEach(() => { global.fetch = fetchOriginal })

  it('si la API propia responde, vuelve a estar en línea (las acciones en pausa salen) y el aviso se va', async () => {
    const { result } = renderHook(() => useNetworkStatus())
    act(() => emitir({ isConnected: true, isInternetReachable: false }))
    expect(onlineManager.isOnline()).toBe(false)
    mockFetch.mockResolvedValue(respuesta(200, 'Healthy'))

    let alcanzada: boolean | undefined
    await act(async () => { alcanzada = await reintentarConexionAhora() })

    expect(alcanzada).toBe(true)
    expect(mockFetch).toHaveBeenCalledTimes(1)
    expect(mockFetch.mock.calls[0][0]).toBe(`${API_URL}/health`)
    expect(onlineManager.isOnline()).toBe(true)
    expect(result.current.isConnected).toBe(true)
  })

  it('si la API no responde, sigue sin red', async () => {
    const { result } = renderHook(() => useNetworkStatus())
    act(() => emitir({ isConnected: true, isInternetReachable: false }))
    mockFetch.mockRejectedValue(new TypeError('Network request failed'))

    let alcanzada: boolean | undefined
    await act(async () => { alcanzada = await reintentarConexionAhora() })

    expect(alcanzada).toBe(false)
    expect(onlineManager.isOnline()).toBe(false)
    expect(result.current.isConnected).toBe(false)
  })

  it('una respuesta que no es la de la API (un portal cautivo que contesta 200 con su página) no cuenta como red', async () => {
    const { result } = renderHook(() => useNetworkStatus())
    act(() => emitir({ isConnected: true, isInternetReachable: false }))
    mockFetch.mockResolvedValue(respuesta(200, '<html>Iniciá sesión en el wifi</html>'))

    let alcanzada: boolean | undefined
    await act(async () => { alcanzada = await reintentarConexionAhora() })

    expect(alcanzada).toBe(false)
    expect(onlineManager.isOnline()).toBe(false)
    expect(result.current.isConnected).toBe(false)
  })

  it('un aviso posterior de NetInfo manda de nuevo: si vuelve a decir que no hay red, se vuelve a pausar', async () => {
    const { result } = renderHook(() => useNetworkStatus())
    act(() => emitir({ isConnected: true, isInternetReachable: false }))
    mockFetch.mockResolvedValue(respuesta(200, 'Healthy'))
    await act(async () => { await reintentarConexionAhora() })
    expect(onlineManager.isOnline()).toBe(true)

    act(() => emitir({ isConnected: false, isInternetReachable: false }))

    expect(onlineManager.isOnline()).toBe(false)
    expect(result.current.isConnected).toBe(false)
  })
})
