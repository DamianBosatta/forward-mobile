import { act, renderHook } from '@testing-library/react-native'
import { useAuthStore } from '@/features/auth/store/auth.store'
import { storage } from '@/core/utils/storage'
import { borrarBorrador, borrarBorradoresDelUsuario, guardarBorrador, leerBorrador, VIGENCIA_BORRADOR_MS } from '../almacen'
import { useBorradorLocal } from '../useBorradorLocal'

const claves = () => storage.getAllKeys().filter((k) => k.startsWith('borradores:'))
const sesion = (id: string | null) => useAuthStore.setState({ user: id ? ({ id, roles: [], permissions: [] } as never) : null })

beforeEach(() => { jest.useFakeTimers(); storage.clearAll(); sesion('u1') })
afterEach(() => { jest.useRealTimers() })

describe('almacén de borradores por usuario', () => {
  it('guarda con la clave borradores:<usuario>:<clave> y cada usuario ve solo lo suyo', () => {
    guardarBorrador('cobro:cliente:s1', { monto: '10' })
    expect(claves()).toEqual(['borradores:u1:cobro:cliente:s1'])
    expect(leerBorrador('cobro:cliente:s1')?.valor).toEqual({ monto: '10' })
    sesion('u2')
    expect(leerBorrador('cobro:cliente:s1')).toBeNull()
  })

  it('vence a las 24 h del último guardado y lo vencido se borra', () => {
    guardarBorrador('x', { a: 1 }, 1_000)
    expect(leerBorrador('x', 1_000 + VIGENCIA_BORRADOR_MS - 1)).not.toBeNull()
    expect(leerBorrador('x', 1_000 + VIGENCIA_BORRADOR_MS)).toBeNull()
    expect(claves()).toEqual([])
  })

  it('sin sesión no guarda; lo ilegible no se usa', () => {
    sesion(null)
    guardarBorrador('x', 1)
    expect(claves()).toEqual([])
    sesion('u1')
    storage.set('borradores:u1:x', '{no es json')
    expect(leerBorrador('x')).toBeNull()
  })

  it('borrarBorradoresDelUsuario deja los de otro usuario', () => {
    guardarBorrador('a', 1)
    sesion('u2')
    guardarBorrador('a', 2)
    borrarBorradoresDelUsuario('u1')
    expect(claves()).toEqual(['borradores:u2:a'])
    borrarBorrador('a')
    expect(claves()).toEqual([])
  })
})

describe('useBorradorLocal', () => {
  const montar = (valor: { m: string }, extra: { activo?: boolean } = {}) =>
    renderHook((p: { v: { m: string } }) => useBorradorLocal('op', p.v, p.v.m !== '', extra), { initialProps: { v: valor } })

  it('guarda con espera mientras se carga: si matan la app, lo tipeado ya está', () => {
    const r = montar({ m: '' })
    r.rerender({ v: { m: '50' } })
    expect(leerBorrador('op')).toBeNull()
    act(() => { jest.advanceTimersByTime(500) })
    expect(leerBorrador('op')?.valor).toEqual({ m: '50' })
  })

  it('al volver restaura lo guardado y avisa que se retomó', () => {
    guardarBorrador('op', { m: '70' })
    const r = montar({ m: '70' })
    expect(r.result.current.restaurado).toEqual({ m: '70' })
    expect(r.result.current.retomado).toBe(true)
  })

  it('descartar (borrar) no se vuelve a guardar al desmontar', () => {
    const r = montar({ m: '5' })
    act(() => { jest.advanceTimersByTime(500) })
    act(() => { r.result.current.borrar() })
    r.unmount()
    expect(leerBorrador('op')).toBeNull()
  })

  it('al desmontar con datos guarda lo último sin esperar', () => {
    const r = montar({ m: '' })
    r.rerender({ v: { m: '9' } })
    r.unmount()
    expect(leerBorrador('op')?.valor).toEqual({ m: '9' })
  })

  it('sin datos borra lo que había; inactivo (registrada) no guarda', () => {
    guardarBorrador('op', { m: '1' })
    const r = montar({ m: '1' })
    r.rerender({ v: { m: '' } })
    expect(leerBorrador('op')).toBeNull()
    const o = montar({ m: '3' }, { activo: false })
    act(() => { jest.advanceTimersByTime(500) })
    o.unmount()
    expect(leerBorrador('op')).toBeNull()
  })
})

describe('dos copias de la misma pantalla', () => {
  it('la copia vieja, sin cambios, no pisa al desmontar lo que la nueva guardó después', () => {
    const vieja = renderHook(() => useBorradorLocal('op', { m: '1' }, true))
    act(() => { jest.advanceTimersByTime(500) })
    const nueva = renderHook(() => useBorradorLocal('op', { m: '2' }, true))
    nueva.unmount()
    vieja.unmount()
    expect(leerBorrador('op')?.valor).toEqual({ m: '2' })
  })
})
