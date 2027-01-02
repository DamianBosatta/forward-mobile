import { act, renderHook } from '@testing-library/react-native'
import { onlineManager } from '@tanstack/react-query'
import { ApiError } from '@/core/api/client'
import { enPausaSinDatos, useEnLinea, useSinConexionSinDatos, useSinSenalParaAbrir } from '../sinConexion'

afterEach(() => { act(() => onlineManager.setOnline(true)) })

describe('useEnLinea', () => {
  it('sigue al onlineManager de React Query, la misma señal que el aviso de sin conexión', () => {
    const { result } = renderHook(() => useEnLinea())
    expect(result.current).toBe(true)
    act(() => onlineManager.setOnline(false))
    expect(result.current).toBe(false)
  })
})

describe('useSinConexionSinDatos', () => {
  it('sin red y sin datos guardados es "sin conexión", no "vacío"', () => {
    act(() => onlineManager.setOnline(false))
    const { result } = renderHook(() => useSinConexionSinDatos({ data: undefined, fetchStatus: 'idle' }))
    expect(result.current).toBe(true)
  })

  it('con la consulta en pausa y sin datos también es "sin conexión"', () => {
    const { result } = renderHook(() => useSinConexionSinDatos({ data: undefined, fetchStatus: 'paused' }))
    expect(result.current).toBe(true)
  })

  it('con datos guardados la lista los muestra: no es "sin conexión"', () => {
    act(() => onlineManager.setOnline(false))
    const { result } = renderHook(() => useSinConexionSinDatos({ data: [], fetchStatus: 'paused' }))
    expect(result.current).toBe(false)
  })

  it('con red y la consulta andando no es "sin conexión"', () => {
    const { result } = renderHook(() => useSinConexionSinDatos({ data: undefined, fetchStatus: 'fetching' }))
    expect(result.current).toBe(false)
  })
})

describe('enPausaSinDatos', () => {
  it('solo una consulta en pausa y sin nada guardado', () => {
    expect(enPausaSinDatos({ data: undefined, fetchStatus: 'paused' })).toBe(true)
    expect(enPausaSinDatos({ data: [], fetchStatus: 'paused' })).toBe(false)
    expect(enPausaSinDatos({ data: null, fetchStatus: 'paused' })).toBe(false)
    expect(enPausaSinDatos({ data: undefined, fetchStatus: 'idle' })).toBe(false)
    expect(enPausaSinDatos({ data: undefined, fetchStatus: 'fetching' })).toBe(false)
  })
})

describe('useSinSenalParaAbrir', () => {
  const ver = (q: Parameters<typeof useSinSenalParaAbrir>[0]) => renderHook(() => useSinSenalParaAbrir(q)).result.current

  it('sin nada guardado: la pausa y la falla de red son "sin conexión"; un error del servidor no', () => {
    expect(ver({ data: undefined, fetchStatus: 'paused', error: null })).toBe(true)
    expect(ver({ data: undefined, fetchStatus: 'idle', error: new TypeError('Network request failed') })).toBe(true)
    expect(ver({ data: undefined, fetchStatus: 'idle', error: new ApiError(500, 'boom') })).toBe(false)
  })

  it('con datos guardados nunca', () => {
    expect(ver({ data: {}, fetchStatus: 'idle', error: new TypeError('Network request failed') })).toBe(false)
  })
})
