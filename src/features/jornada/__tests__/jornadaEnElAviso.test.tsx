import { act, renderHook } from '@testing-library/react-native'
import { useEnviosEnEspera, useSinMandarPorCola } from '@/core/offline/colasEnDisco'
import { cambiarJornada, type Operacion } from '../lib/estadoJornada'

const pendientes: Operacion[] = [
  { tipo: 'iniciar', id: 'j1', iniciadaEn: '2027-01-02T12:00:00.000Z', conUbicacion: true },
  { tipo: 'ubicacion', id: 'j1', conUbicacion: false },
  { tipo: 'cerrar', id: 'j1', cerradaEn: '2027-01-02T20:00:00.000Z' },
  { tipo: 'visto', id: 'j0' },
]

const anotar = (usuarioId: string, ops: Operacion[]) => cambiarJornada(usuarioId, (e) => ({ ...e, pendientes: ops }))

describe('la jornada en el aviso de acciones que esperan señal', () => {
  it('cuenta lo que sale solo y no el "visto"', () => {
    anotar('u-aviso', pendientes)
    expect(renderHook(() => useEnviosEnEspera('u-aviso', '/inventario/stock')).result.current).toBe(3)
    expect(renderHook(() => useSinMandarPorCola('u-aviso')).result.current.jornada).toEqual({ salenSolas: 3, paraRevisar: 0 })
  })

  it('se actualiza cuando la cola cambia y no cuenta lo de otro usuario', () => {
    anotar('u-cambia', [])
    const { result } = renderHook(() => useEnviosEnEspera('u-cambia', '/'))
    expect(result.current).toBe(0)
    act(() => { anotar('u-cambia', pendientes.slice(0, 1)) })
    expect(result.current).toBe(1)
    expect(renderHook(() => useEnviosEnEspera('u-otro', '/')).result.current).toBe(0)
  })
})
