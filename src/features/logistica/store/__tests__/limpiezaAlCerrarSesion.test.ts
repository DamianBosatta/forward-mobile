/**
 * What a logout does with the trip of the driver console, and when (F7): `cerrarSesion` (core) runs the cleanups this
 * store registers. The order, the awaits and what still runs after a failure are fixed here; `cerrarSesion.test.ts` covers that
 * nothing of the session is left.
 */
const mockPasos: string[] = []
jest.mock('expo-secure-store', () => ({
  getItem: () => 'clave-de-prueba',
  setItem: () => {},
  getItemAsync: async (k: string) => (k === 'forward_biometric_permiso_id' ? 'p-1' : null),
  setItemAsync: async () => {},
  deleteItemAsync: async (k: string) => { mockPasos.push(`borrar ${k}`) },
}))

import { useFiltrosStore } from '@/core/hooks/useFiltroPersistente'
import { cerrarSesion, conectarCierreDeSesion } from '@/core/auth/lib/cerrarSesion'
import { useAuthStore } from '@/core/auth/store/auth.store'
import { useOfertaDeHuella } from '@/core/auth/store/ofertaDeHuella.store'
import { crearQueryClient } from '@/core/query/queryClient'
import { useHojaRutaGuardada } from '../hojaRutaGuardada.store'
import { useLogisticaStore } from '../logistica.store'
import { useParadasPospuestas } from '../paradasPospuestas.store'

const EN_ORDEN = ['tokens', 'cache', 'cache en disco', 'viaje', 'viaje en disco', 'hoja en disco', 'filtros', 'oferta de huella']
const tick = () => new Promise((r) => setTimeout(r, 0))

let soltar: () => void

beforeEach(() => {
  mockPasos.length = 0
  const qc = crearQueryClient()
  const desconectar = conectarCierreDeSesion(qc, { removeClient: async () => { mockPasos.push('cache en disco') } })
  jest.spyOn(qc, 'clear').mockImplementation(() => { mockPasos.push('cache') })
  useAuthStore.setState({ isAuthenticated: true, accessToken: 't1', refreshToken: 'r1', permisoDeOrigen: 'p-1' })
  useHojaRutaGuardada.getState().guardar({ id: 'hoja-1', detalles: [] } as never)
  useLogisticaStore.getState().setActiveTripId('hoja-1')
  useFiltrosStore.getState().poner('socios.lista', { busqueda: 'pepe' })
  useOfertaDeHuella.getState().ofrecer({ username: 'chofer', password: 'secreta' })

  const borrarViaje = useLogisticaStore.persist.clearStorage
  const borrarHoja = useHojaRutaGuardada.persist.clearStorage
  jest.spyOn(useLogisticaStore.persist, 'clearStorage').mockImplementation(() => { mockPasos.push('viaje en disco'); borrarViaje() })
  jest.spyOn(useHojaRutaGuardada.persist, 'clearStorage').mockImplementation(() => { mockPasos.push('hoja en disco'); borrarHoja() })
  const bajas = [
    useAuthStore.subscribe((s, antes) => { if (antes.isAuthenticated && !s.isAuthenticated) mockPasos.push('tokens') }),
    useLogisticaStore.subscribe((s, antes) => { if (antes.activeTripId && !s.activeTripId) mockPasos.push('viaje') }),
    useFiltrosStore.subscribe(() => { mockPasos.push('filtros') }),
    useOfertaDeHuella.subscribe((s, antes) => { if (antes.pendiente && !s.pendiente) mockPasos.push('oferta de huella') }),
  ]
  soltar = () => { bajas.forEach((b) => b()); desconectar() }
})

afterEach(() => {
  soltar()
  jest.restoreAllMocks()
})

describe('the trip at logout', () => {
  it('manual: every step in order, and the fingerprint permission is not touched', async () => {
    await cerrarSesion()
    expect(mockPasos).toEqual(EN_ORDEN)
  })

  it('forced: the same steps in the same order, and the fingerprint permission last', async () => {
    await cerrarSesion({ forzado: true })
    expect(mockPasos.slice(0, EN_ORDEN.length)).toEqual(EN_ORDEN)
    const huella = mockPasos.slice(EN_ORDEN.length)
    expect(huella).toContain('borrar forward_biometric_permiso')
    expect(huella.every((p) => p.startsWith('borrar forward_biometric'))).toBe(true)
  })

  it('a path that only drops the tokens clears the same, in the same order', async () => {
    useAuthStore.getState().logout()
    await tick()
    // The listener of the logout runs before the one of this test: its synchronous part goes ahead of "tokens".
    expect(mockPasos.filter((p) => p !== 'tokens')).toEqual(EN_ORDEN.slice(1))
  })

  it('forgets the trip, its sheet and the postponed stops', async () => {
    useParadasPospuestas.setState({ porHoja: { 'hoja-1': { orden: [] } } } as never)
    await cerrarSesion()
    expect(useLogisticaStore.getState().activeTripId).toBeNull()
    expect(useHojaRutaGuardada.getState().hoja).toBeNull()
    expect(useParadasPospuestas.getState().porHoja).toEqual({})
  })

  it.each([
    ['trip', () => useLogisticaStore.persist, 'viaje'],
    ['sheet', () => useHojaRutaGuardada.persist, 'viaje en disco'],
  ] as const)('waits for the %s to be deleted before the next step', async (_nombre, persist, ultimo) => {
    let terminar = () => {}
    jest.spyOn(persist(), 'clearStorage').mockImplementation(() => new Promise<void>((r) => { terminar = r }) as never)
    const cierre = cerrarSesion()
    await tick()
    expect(mockPasos[mockPasos.length - 1]).toBe(ultimo)
    terminar()
    await cierre
    expect(mockPasos[mockPasos.length - 1]).toBe('oferta de huella')
  })

  const FALLAS = [
    ['throws', () => { throw new Error('disco') }],
    ['rejects', () => Promise.reject(new Error('disco'))],
  ] as const

  it.each(FALLAS)('deleting the trip that %s rejects the logout and the steps after it still run', async (_caso, falla) => {
    jest.spyOn(useLogisticaStore.persist, 'clearStorage').mockImplementation(falla as never)
    await expect(cerrarSesion({ forzado: true })).rejects.toThrow('disco')
    expect(mockPasos.filter((p) => !p.startsWith('borrar '))).toEqual(EN_ORDEN.filter((p) => p !== 'viaje en disco'))
    expect(mockPasos).toContain('borrar forward_biometric_permiso')
    expect(useAuthStore.getState().isAuthenticated).toBe(false)
  })

  it.each(FALLAS)('deleting the sheet that %s rejects the logout and the steps after it still run', async (_caso, falla) => {
    jest.spyOn(useHojaRutaGuardada.persist, 'clearStorage').mockImplementation(falla as never)
    await expect(cerrarSesion({ forzado: true })).rejects.toThrow('disco')
    expect(mockPasos.filter((p) => !p.startsWith('borrar '))).toEqual(EN_ORDEN.filter((p) => p !== 'hoja en disco'))
  })

  it('a reset that throws rejects the logout and the trip and the sheet are still deleted', async () => {
    jest.spyOn(useLogisticaStore.getState(), 'reset').mockImplementation(() => { throw new Error('memoria') })
    await expect(cerrarSesion({ forzado: true })).rejects.toThrow('memoria')
    expect(useLogisticaStore.persist.clearStorage).toHaveBeenCalled()
    expect(useHojaRutaGuardada.persist.clearStorage).toHaveBeenCalled()
  })

  it('a sheet that cannot be dropped does not leave the trip or the postponed stops behind', async () => {
    jest.spyOn(useHojaRutaGuardada.getState(), 'borrar').mockImplementation(() => { throw new Error('disco') })
    const olvidar = jest.spyOn(useParadasPospuestas.getState(), 'olvidarTodo')

    await expect(cerrarSesion()).rejects.toThrow('disco')

    expect(olvidar).toHaveBeenCalled()
    expect(useLogisticaStore.getState().activeTripId).toBeNull()
  })
})

describe('the trip reset when more than one step fails', () => {
  it('runs every step and rejects the logout with the first error', async () => {
    jest.spyOn(useHojaRutaGuardada.getState(), 'borrar').mockImplementation(() => { throw new Error('hoja') })
    const olvidar = jest.spyOn(useParadasPospuestas.getState(), 'olvidarTodo').mockImplementation(() => { throw new Error('paradas') })

    await expect(cerrarSesion()).rejects.toThrow('hoja')

    expect(olvidar).toHaveBeenCalled()
    expect(useLogisticaStore.getState().activeTripId).toBeNull()
  })
})
