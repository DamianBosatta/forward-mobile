import { act, renderHook } from '@testing-library/react-native'
import { storage } from '@/core/utils/storage'
import { useAuthStore } from '@/features/auth/store/auth.store'
import { textoAccionesIlegibles, useColaConsola } from '../useColaConsola'
import { encolarAccion, leerCola, quitarDeCola, accionesIlegibles, type DatosAccion } from '../colaConsola'
import { encolarPosiciones, leerPosiciones, quitarPosiciones } from '../../gps/colaPosiciones'

/**
 * MR-04 (audit 10): the driver's queues no longer drop silently what they cannot read. Rule
 * (plan-mejoras-auditoria-10, MR-04): "usar `respaldarLoRoto` (el componente que ya usa la cola de ventas) y mostrar
 * 'N acciones que no se pudieron leer'. Test: una cola con un registro corrupto lo respalda en `:rotas` y no lo pierde."
 */
const USUARIO = 'u-rotas'
const entrega = (clave: string): DatosAccion => ({
  tipo: 'entrega', clave, hojaDeRutaId: 'h1', paradaId: 'p1', clienteNombre: 'Almacén Don Pepe',
  cuerpo: { claveIdempotencia: clave, nombreReceptor: 'Marta' }, cobrado: 0, conDevolucion: false,
} as DatosAccion)
const posicion = (registradaEn: string) => ({ hojaDeRutaId: 'h1', registradaEn, latitud: -34.6, longitud: -58.4 })

beforeEach(() => {
  for (const k of storage.getAllKeys()) if (k.includes(USUARIO)) storage.remove(k)
})

describe('cola de la consola: lo ilegible se respalda (MR-04)', () => {
  it('un registro corrupto se respalda en :rotas al escribir, no se pierde, y se cuenta', () => {
    const buena = encolarAccion(USUARIO, entrega('k-ok'), 1_000)
    const corrupta = { clave: 'k-rota', tipo: 'entrega', hojaDeRutaId: 'h1' }
    storage.set(`consola-sin-senal:${USUARIO}`, JSON.stringify([buena, corrupta, 42]))
    expect(accionesIlegibles(USUARIO)).toBe(0)

    encolarAccion(USUARIO, entrega('k-nueva'), 2_000)

    expect(leerCola(USUARIO).map((a) => a.clave)).toEqual(['k-ok', 'k-nueva'])
    const rotas = JSON.parse(storage.getString(`consola-sin-senal:${USUARIO}:rotas`) ?? '[]')
    expect(rotas).toEqual([corrupta, 42])
    expect(accionesIlegibles(USUARIO)).toBe(2)
  })

  it('un texto que no es JSON se respalda entero y la cola sigue andando', () => {
    storage.set(`consola-sin-senal:${USUARIO}`, '{no es json')
    encolarAccion(USUARIO, entrega('k-1'), 1_000)
    expect(leerCola(USUARIO).map((a) => a.clave)).toEqual(['k-1'])
    expect(storage.getString(`consola-sin-senal:${USUARIO}:rotas`)).toContain('{no es json')
    expect(accionesIlegibles(USUARIO)).toBe(1)
  })

  it('sacar una acción de una cola sana no respalda nada', () => {
    encolarAccion(USUARIO, entrega('k-1'), 1_000)
    quitarDeCola(USUARIO, 'k-1')
    expect(storage.getString(`consola-sin-senal:${USUARIO}:rotas`)).toBeUndefined()
    expect(accionesIlegibles(USUARIO)).toBe(0)
  })
})

describe('cola de posiciones del GPS: lo ilegible se respalda (MR-04)', () => {
  it('un registro corrupto se respalda en :rotas al escribir y no se pierde con las escrituras siguientes', () => {
    encolarPosiciones(USUARIO, [posicion('2026-12-02T10:00:00Z')])
    const [buena] = leerPosiciones(USUARIO)
    const corrupta = { hojaDeRutaId: 'h1', latitud: 'x' }
    storage.set(`posiciones-viaje:${USUARIO}`, JSON.stringify([buena, corrupta]))

    encolarPosiciones(USUARIO, [posicion('2026-12-02T10:01:00Z')])

    expect(leerPosiciones(USUARIO).map((p) => p.registradaEn)).toEqual(['2026-12-02T10:00:00Z', '2026-12-02T10:01:00Z'])
    const rotas = () => JSON.parse(storage.getString(`posiciones-viaje:${USUARIO}:rotas`) ?? '[]')
    expect(rotas()).toEqual([corrupta])
    quitarPosiciones(USUARIO, leerPosiciones(USUARIO))
    expect(rotas()).toEqual([corrupta])
  })
})

describe('el aviso de la consola (MR-04)', () => {
  it('la cola cuenta lo respaldado en vivo y lo dice con la frase del plan', () => {
    useAuthStore.setState({ user: { id: USUARIO, username: 'chofer', roles: [], permissions: [] } } as never)
    const { result } = renderHook(() => useColaConsola())
    expect(result.current.ilegibles).toBe(0)

    storage.set(`consola-sin-senal:${USUARIO}`, JSON.stringify([{ clave: 'k-rota' }, 7, 'x']))
    act(() => { encolarAccion(USUARIO, entrega('k-1'), 1_000) })

    expect(result.current.ilegibles).toBe(3)
    expect(textoAccionesIlegibles(result.current.ilegibles)).toBe('3 acciones que no se pudieron leer')
    expect(textoAccionesIlegibles(1)).toBe('1 acción que no se pudo leer')
  })

  it('una cola con un registro roto que solo se lee (nada se encola ni se manda) igual se respalda y el aviso la cuenta', () => {
    useAuthStore.setState({ user: { id: USUARIO, username: 'chofer', roles: [], permissions: [] } } as never)
    const buena = encolarAccion(USUARIO, entrega('k-ok'), 1_000)
    const corrupta = { clave: 'k-rota', tipo: 'entrega' }
    storage.set(`consola-sin-senal:${USUARIO}`, JSON.stringify([buena, corrupta]))

    const { result } = renderHook(() => useColaConsola())

    expect(result.current.ilegibles).toBe(1)
    expect(result.current.items.map((a) => a.clave)).toEqual(['k-ok'])
    expect(JSON.parse(storage.getString(`consola-sin-senal:${USUARIO}:rotas`) ?? '[]')).toEqual([corrupta])
  })

  it('abrir la consola con una cola sana no escribe ni respalda nada', () => {
    useAuthStore.setState({ user: { id: USUARIO, username: 'chofer', roles: [], permissions: [] } } as never)
    encolarAccion(USUARIO, entrega('k-2'), 2_000)
    encolarAccion(USUARIO, entrega('k-1'), 1_000)
    const antes = storage.getString(`consola-sin-senal:${USUARIO}`)

    const { result } = renderHook(() => useColaConsola())

    expect(result.current.ilegibles).toBe(0)
    expect(storage.getString(`consola-sin-senal:${USUARIO}`)).toBe(antes)
    expect(storage.getString(`consola-sin-senal:${USUARIO}:rotas`)).toBeUndefined()
  })
})
