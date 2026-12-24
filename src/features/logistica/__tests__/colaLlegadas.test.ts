import { ApiError } from '@/core/api/client'
import { storage } from '@/core/utils/storage'
import { TOPE_DE_INTENTOS } from '@/core/utils/colasSinSenal'
import { useAuthStore } from '@/features/auth/store/auth.store'
import { cambiarEstado, encolarAccion, leerCola, quitarDeCola, resuelveParada, type DatosAccion } from '../cola/colaConsola'
import { encolarDeshacerLlegada, encolarLlegada } from '../cola/encolarLlegada'
import { encolarPosponer } from '../cola/encolarPosponer'
import { enviarPendientesConsola, saleDetras } from '../cola/enviarConsola'
import { llegadaEnPantalla } from '../cola/llegadas'
import { queEs } from '../cola/PildoraColaConsola'
import { useHojaRutaGuardada, type ActiveHojaRuta } from '../store/hojaRutaGuardada.store'

/**
 * S4/S5: "¡Llegué!" and its "Deshacer" travel in the driver's offline queue. They resolve nothing, and what happened on
 * one stop reaches the server in the order it happened (a late "Volver más tarde" clears a newer arrival there).
 */

const mockPost = jest.fn()
jest.mock('@/core/api/client', () => ({
  ...jest.requireActual('@/core/api/client'),
  api: { post: (url: string, body?: unknown) => mockPost(url, body) },
}))

const USUARIO = 'u1'
const HOJA = '/api/v1/Logistica/hojas-ruta/h1'
const visita = (paradaIds: string[]) => ({ hojaDeRutaId: 'h1', paradaIds, clienteNombre: 'Abel' })
const llegar = (ids: string[], ahora: number) => encolarLlegada(USUARIO, visita(ids), ahora)
const deshacer = (ids: string[], ahora: number) => encolarDeshacerLlegada(USUARIO, visita(ids), ahora)
const posponer = (paradaId: string, ahora: number) =>
  encolarPosponer(USUARIO, { hojaDeRutaId: 'h1', paradaId, clienteNombre: 'Abel', deCobro: false }, ahora)
const entrega = (paradaId: string, ahora: number) => encolarAccion(USUARIO, {
  tipo: 'entrega', clave: `e-${paradaId}`, hojaDeRutaId: 'h1', paradaId, clienteNombre: 'Abel',
  cuerpo: { claveIdempotencia: `e-${paradaId}` }, cobrado: 0, conDevolucion: false,
} as DatosAccion, ahora)
const rechazo = (status: number, codigo?: string) => new ApiError(status, 'rechazado', [], codigo as never)
/** The 15 s time limit of `api`: the request is aborted. */
const seCuelga = () => new Promise((_, rechazar) => {
  setTimeout(() => rechazar(Object.assign(new Error('Aborted'), { name: 'AbortError' })), 15_000)
})
const urls = () => mockPost.mock.calls.map(([u]) => (u as string).replace(HOJA, ''))
const iso = (ms: number) => new Date(ms).toISOString()

beforeEach(() => {
  useAuthStore.setState({ user: { id: USUARIO } } as never)
  mockPost.mockReset().mockResolvedValue([])
  for (const a of leerCola(USUARIO)) quitarDeCola(USUARIO, a.clave)
  storage.remove(`consola-sin-senal:${USUARIO}`)
  useHojaRutaGuardada.getState().borrar()
})

describe('what goes to the server', () => {
  it('every stop of the visit goes in one request with the time of the tap, never the time of sending', async () => {
    llegar(['p1', 'p2'], 1000)
    await expect(enviarPendientesConsola(USUARIO)).resolves.toBe('completa')
    expect(mockPost.mock.calls).toEqual([[`${HOJA}/llegadas`, { paradaIds: ['p1', 'p2'], llegoEn: iso(1000) }]])
    expect(leerCola(USUARIO)).toEqual([])
  })

  it('"Deshacer" sends only the stops', async () => {
    deshacer(['p1', 'p2'], 1000)
    await enviarPendientesConsola(USUARIO)
    expect(mockPost.mock.calls).toEqual([[`${HOJA}/llegadas/deshacer`, { paradaIds: ['p1', 'p2'] }]])
  })
})

describe('order per stop', () => {
  it('mark, undo, mark, postpone, mark again and deliver go out in that order', async () => {
    llegar(['p1', 'p2'], 1000); deshacer(['p1', 'p2'], 2000); llegar(['p1', 'p2'], 3000); posponer('p1', 4000)
    entrega('p2', 5000); llegar(['p1'], 6000); entrega('p1', 7000)
    await expect(enviarPendientesConsola(USUARIO)).resolves.toBe('completa')
    expect(urls()).toEqual(['/llegadas', '/llegadas/deshacer', '/llegadas', '/paradas/p1/posponer', '/paradas/p2/entregar', '/llegadas', '/paradas/p1/entregar'])
    expect(leerCola(USUARIO)).toEqual([])
  })

  it('a report queued while the arrival of its stop is on its way goes out behind it, once', async () => {
    llegar(['p1', 'p2'], 1000)
    const ronda = enviarPendientesConsola(USUARIO)
    entrega('p2', 2000)
    await ronda
    expect(urls()).toEqual(['/llegadas', '/paradas/p2/entregar'])
  })

  it('a postponement the server fails on holds the newer arrival of its stop, never a delivery', async () => {
    mockPost.mockImplementation((u: string) => (u.endsWith('/p1/posponer') ? Promise.reject(rechazo(500)) : Promise.resolve([])))
    posponer('p1', 1000); llegar(['p1', 'p2'], 2000); entrega('p2', 3000); entrega('p3', 4000)
    await expect(enviarPendientesConsola(USUARIO)).resolves.toBe('sinSenal')
    // The arrival of p2 travels with p1's, so it waits; the delivery of p2 does not.
    expect(urls()).toEqual(['/paradas/p1/posponer', '/paradas/p2/entregar', '/paradas/p3/entregar'])
    mockPost.mockReset().mockResolvedValue([])
    await expect(enviarPendientesConsola(USUARIO)).resolves.toBe('completa')
    expect(urls()).toEqual(['/paradas/p1/posponer', '/llegadas'])
  })
})

describe('a failed arrival never costs a delivery', () => {
  it.each([[409, 'EstadoInvalido'], [404, undefined], [403, undefined], [400, undefined]])(
    'rejected (%s): it is dropped and the delivery goes out in the same round', async (status, codigo) => {
      mockPost.mockImplementation((u: string) => (u.endsWith('/llegadas') ? Promise.reject(rechazo(status, codigo)) : Promise.resolve({})))
      const alFallar = jest.fn()
      llegar(['p1'], 1000); entrega('p1', 2000)
      await expect(enviarPendientesConsola(USUARIO, { alFallar })).resolves.toBe('completa')
      expect(urls()).toEqual(['/llegadas', '/paradas/p1/entregar'])
      expect(leerCola(USUARIO)).toEqual([])
      expect(alFallar).not.toHaveBeenCalled()
    })

  const llegadasQueFallan = (e: unknown) =>
    mockPost.mockImplementation((u: string) => (u.endsWith('/llegadas') ? Promise.reject(e) : Promise.resolve({})))

  it.each([
    ['arrival', '/llegadas', () => llegar(['p1'], 1000)],
    ['undo', '/llegadas/deshacer', () => deshacer(['p1'], 1000)],
    ['postponement', '/paradas/p1/posponer', () => posponer('p1', 1000)],
  ])('the %s hangs: the delivery leaves in the same round, after one 15 s time limit, and the action keeps waiting', async (_que, ruta, encolar) => {
    jest.useFakeTimers()
    try {
      mockPost.mockImplementation((u: string) => (u.endsWith(ruta) ? seCuelga() : Promise.resolve({})))
      const a = encolar()
      entrega('p1', 2000)
      const ronda = enviarPendientesConsola(USUARIO)
      await jest.advanceTimersByTimeAsync(14_999)
      expect(urls()).toEqual([ruta])
      await jest.advanceTimersByTimeAsync(1)
      expect(urls()).toEqual([ruta, '/paradas/p1/entregar'])
      await expect(ronda).resolves.toBe('sinSenal')
      expect(leerCola(USUARIO)).toEqual([{ ...a, estado: { tipo: 'esperando', intentos: 1, fallosDelTope: 1 } }])
    } finally {
      jest.useRealTimers()
    }
  })

  it('the server fails on it: the delivery goes out, and its time is kept and sent later', async () => {
    llegadasQueFallan(rechazo(503))
    llegar(['p1'], 1000); entrega('p1', 2000)
    for (let i = 0; i < 3; i++) await expect(enviarPendientesConsola(USUARIO)).resolves.toBe('sinSenal')
    expect(urls()).toEqual(['/llegadas', '/paradas/p1/entregar', '/llegadas', '/llegadas'])
    mockPost.mockReset().mockResolvedValue([])
    await expect(enviarPendientesConsola(USUARIO)).resolves.toBe('completa')
    expect(mockPost.mock.calls).toEqual([[`${HOJA}/llegadas`, { paradaIds: ['p1'], llegoEn: iso(1000) }]])
  })

  it('a postponement behind a failing arrival is not lost when the other stop of the visit is delivered', async () => {
    llegadasQueFallan(rechazo(500))
    llegar(['p1', 'p2'], 1000); posponer('p1', 2000); entrega('p2', 3000)
    for (let i = 0; i < 3; i++) await enviarPendientesConsola(USUARIO)
    expect(urls()).toEqual(['/llegadas', '/paradas/p2/entregar', '/llegadas', '/llegadas'])
    expect(leerCola(USUARIO).map((a) => a.tipo)).toEqual(['llegada', 'posponer'])
    mockPost.mockReset().mockResolvedValue([])
    await expect(enviarPendientesConsola(USUARIO)).resolves.toBe('completa')
    expect(urls()).toEqual(['/llegadas', '/paradas/p1/posponer'])
  })

  it('a postponement that fails again and again with a report behind each time is not lost: same key and time once it works', async () => {
    mockPost.mockImplementation((u: string) => (u.endsWith('/posponer') ? Promise.reject(rechazo(500)) : Promise.resolve([])))
    const { cuerpo } = posponer('p1', 1000)
    llegar(['p1', 'p2', 'p3'], 2000)
    for (const p of ['p2', 'p3']) { entrega(p, 3000); await enviarPendientesConsola(USUARIO) }
    expect(urls()).toEqual(['/paradas/p1/posponer', '/paradas/p2/entregar', '/paradas/p1/posponer', '/paradas/p3/entregar'])
    mockPost.mockReset().mockResolvedValue([])
    await expect(enviarPendientesConsola(USUARIO)).resolves.toBe('completa')
    expect(mockPost.mock.calls[0]).toEqual([`${HOJA}/paradas/p1/posponer`, cuerpo])
    expect(urls()).toEqual(['/paradas/p1/posponer', '/llegadas'])
  })

  it('without network, or with the session expired, nothing goes out and the order stays', async () => {
    for (const e of [new TypeError('Network request failed'), rechazo(401)]) {
      llegadasQueFallan(e)
      llegar(['p1'], 1000); entrega('p1', 2000)
      await expect(enviarPendientesConsola(USUARIO)).resolves.toBe('sinSenal')
      expect(urls()).toEqual(['/llegadas'])
      expect(leerCola(USUARIO).map((a) => a.tipo)).toEqual(['llegada', 'entrega'])
      for (const a of leerCola(USUARIO)) quitarDeCola(USUARIO, a.clave)
      mockPost.mockClear()
    }
  })

  it('at the cap it is dropped and lets the delivery out', async () => {
    mockPost.mockImplementation((u: string) => (u.endsWith('/llegadas') ? Promise.reject(rechazo(500)) : Promise.resolve({})))
    const a = llegar(['p1'], 1000)
    cambiarEstado(USUARIO, a.clave, { tipo: 'esperando', intentos: 7, fallosDelTope: TOPE_DE_INTENTOS - 1 })
    entrega('p1', 2000)
    await expect(enviarPendientesConsola(USUARIO)).resolves.toBe('completa')
    expect(urls()).toEqual(['/llegadas', '/paradas/p1/entregar'])
  })

  it('it does not replace a delivery of that stop left for review', () => {
    entrega('p1', 1000)
    cambiarEstado(USUARIO, 'e-p1', { tipo: 'revisar', mensaje: 'x' })
    llegar(['p1'], 2000); deshacer(['p1'], 3000)
    expect(leerCola(USUARIO).map((a) => a.tipo)).toEqual(['entrega', 'llegada', 'deshacerLlegada'])
  })

  it('neither resolves the stop; the list names them', () => {
    const [a, b] = [llegar(['p1'], 1000), deshacer(['p1'], 2000)]
    expect([a, b].map(resuelveParada)).toEqual([false, false])
    expect([a, b].map(queEs)).toEqual(['¡Llegué!', 'Deshacer la llegada'])
  })
})

describe('a report about to go straight to the server (`saleDetras`)', () => {
  const fallan = (e: unknown) => mockPost.mockRejectedValue(e)

  it('nothing waiting, or what waited went out first: it goes straight', async () => {
    await expect(saleDetras(USUARIO, 'p1')).resolves.toBe(false)
    expect(mockPost).not.toHaveBeenCalled()
    deshacer(['p1'], 1000)
    await expect(saleDetras(USUARIO, 'p1')).resolves.toBe(false)
    expect(urls()).toEqual(['/llegadas/deshacer'])
  })

  it('without network it waits in the queue, behind', async () => {
    fallan(new TypeError('Network request failed'))
    llegar(['p1'], 1000)
    await expect(saleDetras(USUARIO, 'p1')).resolves.toBe(true)
  })

  it('the server fails on what waited: it goes straight, and the next one does not wait for it again', async () => {
    fallan(rechazo(500))
    llegar(['p1', 'p2'], 1000); posponer('p1', 2000)
    await expect(saleDetras(USUARIO, 'p1')).resolves.toBe(false)
    expect(urls()).toEqual(['/llegadas'])
    await expect(saleDetras(USUARIO, 'p1')).resolves.toBe(false)
    await expect(saleDetras(USUARIO, 'p2')).resolves.toBe(false)
    expect(mockPost).toHaveBeenCalledTimes(1)
    expect(leerCola(USUARIO)).toHaveLength(2)
  })
})

describe('the arrival the driver sees', () => {
  const de = (id: string, servidor?: string | null) => llegadaEnPantalla(id, servidor, leerCola(USUARIO))

  it('a waiting arrival already counts, for every stop of the visit; the first time stays', () => {
    llegar(['p1', 'p2'], 1000); llegar(['p1'], 2000)
    expect([de('p1'), de('p2'), de('p3')]).toEqual([iso(1000), iso(1000), null])
    expect(de('p1', iso(500))).toBe(iso(500))
  })

  it('"Deshacer" and "Volver más tarde" clear it, and it can be marked again', () => {
    deshacer(['p1'], 1000)
    expect(de('p1', iso(500))).toBeNull()
    llegar(['p1'], 2000)
    expect(de('p1', iso(500))).toBe(iso(2000))
    posponer('p1', 3000)
    expect(de('p1', iso(500))).toBeNull()
  })

  it('once sent it stays on screen without asking for the trip again: the answer goes into the saved one', async () => {
    useHojaRutaGuardada.getState().guardar({
      id: 'h1', detalles: [{ id: 'p1' }, { id: 'p2' }], paradasCobro: [{ id: 'pc1' }],
    } as unknown as ActiveHojaRuta)
    mockPost.mockResolvedValueOnce([{ paradaId: 'p1', llegadaMarcadaEn: iso(900) }, { paradaId: 'pc1', llegadaMarcadaEn: iso(1000) }])
    llegar(['p1', 'pc1'], 1000)
    await enviarPendientesConsola(USUARIO)
    const hoja = () => useHojaRutaGuardada.getState().hoja
    expect(hoja()?.detalles?.map((p) => p.llegadaMarcadaEn)).toEqual([iso(900), undefined])
    expect(hoja()?.paradasCobro?.[0].llegadaMarcadaEn).toBe(iso(1000))
    posponer('p1', 2000)
    await enviarPendientesConsola(USUARIO)
    expect(hoja()?.detalles?.[0].llegadaMarcadaEn).toBeNull()
  })
})
