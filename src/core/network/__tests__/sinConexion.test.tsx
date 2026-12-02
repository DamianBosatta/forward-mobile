import { act, renderHook } from '@testing-library/react-native'
import { onlineManager } from '@tanstack/react-query'
import { useEnLinea, useSinConexionSinDatos } from '../sinConexion'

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
