/**
 * MF-01 = MR-01 (audit 11): the idempotency key of a money operation survives the app being killed. The phone's disk
 * is a Map that outlives `jest.resetModules()` (a reload of every module, like reopening the app).
 */
const mockDisco = new Map<string, string>()
let mockUsuario: string | null = 'u1'

jest.mock('@/core/utils/storage', () => ({
  storage: {
    getString: (k: string) => mockDisco.get(k),
    set: (k: string, v: string) => { mockDisco.set(k, v) },
    remove: (k: string) => { mockDisco.delete(k) },
    getAllKeys: () => [...mockDisco.keys()],
  },
}))
jest.mock('@/core/auth/store/auth.store', () => ({
  useAuthStore: { getState: () => ({ user: mockUsuario ? { id: mockUsuario } : null }) },
}))

type Modulo = typeof import('../idempotencia')
/** A fresh copy of the module: what the app loads after being killed and reopened. */
const reabrirApp = (): Modulo => {
  jest.resetModules()
  return require('../idempotencia') as Modulo
}

const HORA = 60 * 60_000
const sinRespuesta = () => Promise.reject(new Error('Network request failed'))

beforeEach(() => {
  mockDisco.clear()
  mockUsuario = 'u1'
})

describe('money operation keys are kept on the phone, per user', () => {
  it('the POST arrives, the answer is lost, the app is killed: the retry after reopening sends the same key', async () => {
    const antes = reabrirApp()
    const enviadas: string[] = []
    await expect(antes.conClave(antes.crearIntento('gasto'), { monto: 1500 }, (c) => { enviadas.push(c.claveIdempotencia); return sinRespuesta() }))
      .rejects.toThrow()

    const despues = reabrirApp()
    await despues.conClave(despues.crearIntento('gasto'), { monto: 1500 }, (c) => { enviadas.push(c.claveIdempotencia); return Promise.resolve('ok') })

    expect(enviadas).toHaveLength(2)
    expect(enviadas[1]).toBe(enviadas[0])
  })

  it('a confirmed success clears the key from the phone: the next identical operation is another key', async () => {
    const m = reabrirApp()
    const intento = m.crearIntento('gasto')
    const enviadas: string[] = []
    const ok = (c: { claveIdempotencia: string }) => { enviadas.push(c.claveIdempotencia); return Promise.resolve('ok') }
    await m.conClave(intento, { monto: 1500 }, ok)
    expect([...mockDisco.keys()].filter((k) => k.startsWith('idempotencia:'))).toEqual([])
    const otra = reabrirApp()
    await otra.conClave(otra.crearIntento('gasto'), { monto: 1500 }, ok)
    expect(enviadas[1]).not.toBe(enviadas[0])
  })

  it('each operation has its own keys: the same body and route on two operations never share a key', () => {
    const m = reabrirApp()
    expect(m.crearIntento('reabrir').paraCuerpo({}, 'v1')).not.toBe(m.crearIntento('descartar').paraCuerpo({}, 'v1'))
  })

  it('each user has their own keys', () => {
    const m = reabrirApp()
    const intento = m.crearIntento('gasto')
    const deU1 = intento.paraCuerpo({ monto: 1 })
    mockUsuario = 'u2'
    expect(intento.paraCuerpo({ monto: 1 })).not.toBe(deU1)
    mockUsuario = 'u1'
    expect(intento.paraCuerpo({ monto: 1 })).toBe(deU1)
  })

  it('a key older than 24 h is replaced by a new one', () => {
    const m = reabrirApp()
    const intento = m.crearIntento('gasto')
    const vieja = intento.paraCuerpo({ monto: 1 }, '', 0)
    expect(intento.paraCuerpo({ monto: 1 }, '', 23 * HORA)).toBe(vieja)
    expect(intento.paraCuerpo({ monto: 1 }, '', 24 * HORA)).not.toBe(vieja)
  })

  it('an unreadable stored list is not trusted: a new key comes out', () => {
    const m = reabrirApp()
    mockDisco.set('idempotencia:u1:gasto', '{roto')
    expect(m.crearIntento('gasto').paraCuerpo({ monto: 1 })).toMatch(/^mobile-/)
  })

  it('without a session the key lives in memory only, as before', () => {
    mockUsuario = null
    const m = reabrirApp()
    const intento = m.crearIntento('gasto')
    expect(intento.paraCuerpo({ monto: 1 })).toBe(intento.paraCuerpo({ monto: 1 }))
    expect(mockDisco.size).toBe(0)
  })
})

describe('a confirmed key is cleared from every fingerprint that points at it', () => {
  it('after a restart, confirming B (stored under the key of A) leaves no fingerprint pointing at that key', () => {
    const antes = reabrirApp()
    const intento = antes.crearIntento('cobro')
    const deA = intento.paraCuerpo({ monto: 1000 })
    intento.paraCuerpo({ monto: 2500 })
    // B is stored under the key of A (a body edited and resent under the key of the first send).
    const lista = 'idempotencia:u1:cobro'
    const guardadas = antes.leerClavesGuardadas(lista)
    expect(Object.keys(guardadas)).toHaveLength(2)
    for (const g of Object.values(guardadas)) g.clave = deA
    antes.escribirClavesGuardadas(lista, guardadas)

    const despues = reabrirApp().crearIntento('cobro')
    expect(despues.paraCuerpo({ monto: 2500 })).toBe(deA)
    despues.terminar({ monto: 2500 }) // after a restart only B is known
    expect(despues.paraCuerpo({ monto: 1000 })).not.toBe(deA)
  })

  it('a fingerprint stored under another key never keeps that key past 24 h from its creation', () => {
    const m = reabrirApp()
    const intento = m.crearIntento('cobro')
    const deA = intento.paraCuerpo({ monto: 1 }, '', 0)
    intento.paraCuerpo({ monto: 2 }, '', 20 * HORA)
    const lista = 'idempotencia:u1:cobro'
    const guardadas = m.leerClavesGuardadas(lista)
    for (const g of Object.values(guardadas)) Object.assign(g, { clave: deA, en: 0 })
    m.escribirClavesGuardadas(lista, guardadas)

    expect(intento.paraCuerpo({ monto: 2 }, '', 23 * HORA)).toBe(deA)
    expect(intento.paraCuerpo({ monto: 2 }, '', 26 * HORA)).not.toBe(deA)
  })
})

describe('a key that belongs to something that changes its name (a sale and its draft, S8)', () => {
  it('moves to the new name, survives a restart there, and the old name starts over', () => {
    const intento = reabrirApp().crearIntento('venta')
    const clave = intento.paraCuerpo('carrito:1')
    intento.mover('carrito:1', 'borrador:9')
    const despues = reabrirApp().crearIntento('venta')
    expect(despues.paraCuerpo('borrador:9')).toBe(clave)
    expect(despues.paraCuerpo('carrito:1')).not.toBe(clave)
  })

  it('moving what has no key leaves the one of the destination alone', () => {
    const intento = reabrirApp().crearIntento('venta')
    const clave = intento.paraCuerpo('borrador:9')
    intento.mover('carrito:1', 'borrador:9')
    expect(intento.paraCuerpo('borrador:9')).toBe(clave)
  })

  it('without a session it moves in memory', () => {
    mockUsuario = null
    const intento = reabrirApp().crearIntento('venta')
    const clave = intento.paraCuerpo('carrito:1')
    intento.mover('carrito:1', 'borrador:9')
    expect(intento.paraCuerpo('borrador:9')).toBe(clave)
  })

  it('`olvidar` drops a key whatever its name is by then, and only that one', () => {
    const intento = reabrirApp().crearIntento('venta')
    const clave = intento.paraCuerpo('carrito:1')
    const otra = intento.paraCuerpo('borrador:5')
    intento.mover('carrito:1', 'borrador:9')
    intento.olvidar(clave)
    expect(intento.paraCuerpo('borrador:9')).not.toBe(clave)
    expect(intento.paraCuerpo('borrador:5')).toBe(otra)
  })

  it('an operation can keep its keys longer than 24 h', () => {
    const intento = reabrirApp().crearIntento('venta', 7 * 24 * HORA)
    const clave = intento.paraCuerpo('borrador:9', '', 0)
    // Another key written in between does not drop it either.
    intento.paraCuerpo('borrador:5', '', 100 * HORA)
    expect(intento.paraCuerpo('borrador:9', '', 167 * HORA)).toBe(clave)
    expect(intento.paraCuerpo('borrador:9', '', 168 * HORA)).not.toBe(clave)
  })
})
