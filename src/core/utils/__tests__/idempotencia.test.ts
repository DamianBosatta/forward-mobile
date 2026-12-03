import { conClave, crearIntento } from '../idempotencia'
import { storage } from '../storage'
import { useAuthStore } from '@/features/auth/store/auth.store'

const enviadas = () => {
  const claves: string[] = []
  return { claves, enviar: (c: { claveIdempotencia: string }) => { claves.push(c.claveIdempotencia); return Promise.resolve('ok') } }
}

describe('conClave: una clave por intento del usuario', () => {
  it('manda la clave en el cuerpo sin tocar lo demás', async () => {
    const intento = crearIntento('prueba')
    const e = jest.fn().mockResolvedValue('ok')
    await conClave(intento, { monto: 10 }, e)
    expect(e).toHaveBeenCalledWith({ monto: 10, claveIdempotencia: expect.stringMatching(/^mobile-/) })
  })

  it('un reintento tras un fallo (red, 4xx, 5xx) repite la misma clave', async () => {
    const intento = crearIntento('prueba')
    const claves: string[] = []
    const falla = (c: { claveIdempotencia: string }) => { claves.push(c.claveIdempotencia); return Promise.reject(new Error('Network request failed')) }
    await expect(conClave(intento, { monto: 10 }, falla)).rejects.toThrow()
    await expect(conClave(intento, { monto: 10 }, falla)).rejects.toThrow()
    await conClave(intento, { monto: 10 }, (c) => { claves.push(c.claveIdempotencia); return Promise.resolve('ok') })
    expect(new Set(claves).size).toBe(1)
    expect(claves).toHaveLength(3)
  })

  it('un doble toque (dos envíos seguidos con el mismo cuerpo) manda la misma clave', async () => {
    const intento = crearIntento('prueba')
    const { claves, enviar } = enviadas()
    await Promise.all([conClave(intento, { monto: 10 }, enviar), conClave(intento, { monto: 10 }, enviar)])
    expect(claves[1]).toBe(claves[0])
  })

  it('al terminar bien, el intento siguiente con el mismo cuerpo es otra operación y otra clave', async () => {
    const intento = crearIntento('prueba')
    const { claves, enviar } = enviadas()
    await conClave(intento, { monto: 10 }, enviar)
    await conClave(intento, { monto: 10 }, enviar)
    expect(claves[1]).not.toBe(claves[0])
  })

  it('si el usuario cambió el cuerpo tras un error, sale otra clave (el servidor da 409 a la misma con otro cuerpo)', async () => {
    const intento = crearIntento('prueba')
    const { claves, enviar } = enviadas()
    await expect(conClave(intento, { monto: 10 }, () => Promise.reject(new Error('x')))).rejects.toThrow()
    const antes = intento.paraCuerpo({ monto: 10 })
    await conClave(intento, { monto: 20 }, enviar)
    expect(claves[0]).not.toBe(antes)
    // Y volver al cuerpo anterior reencuentra su clave: sigue siendo el mismo intento.
    expect(intento.paraCuerpo({ monto: 10 })).toBe(antes)
  })

  it('la ruta cuenta: el mismo cuerpo contra otro id es otra operación (dos compras a la par no se pisan)', async () => {
    const intento = crearIntento('prueba')
    expect(intento.paraCuerpo({}, 'a')).not.toBe(intento.paraCuerpo({}, 'b'))
    expect(intento.paraCuerpo({}, 'a')).toBe(intento.paraCuerpo({}, 'a'))
  })

  it('acota la memoria: no guarda más de 50 intentos sin terminar', () => {
    const intento = crearIntento('prueba')
    const primera = intento.paraCuerpo({ n: 0 })
    for (let n = 1; n <= 60; n++) intento.paraCuerpo({ n })
    expect(intento.paraCuerpo({ n: 0 })).not.toBe(primera)
  })
})

/**
 * MR-02 (audit 10): the key of an alta that got no answer survives the app being killed. Rule (plan-mejoras-auditoria-10,
 * MR-02): stored in the encrypted per-user MMKV, valid 7 days (the server keeps it 30), dropped when the call ends well.
 */
describe('crearIntento con nombre: la clave sobrevive al cierre de la app (MR-02)', () => {
  const DIA = 24 * 60 * 60_000
  const conUsuario = (id: string | null) =>
    useAuthStore.setState({ user: id ? ({ id, username: id } as never) : null })
  const lista = (usuario: string, nombre: string) => storage.getString(`idempotencia:${usuario}:${nombre}`)
  const falla = () => Promise.reject(new Error('Network request failed'))

  beforeEach(() => {
    for (const k of storage.getAllKeys()) if (k.startsWith('idempotencia:')) storage.remove(k)
    conUsuario('u1')
  })
  afterEach(() => {
    jest.restoreAllMocks()
    conUsuario(null)
  })

  it('un reintento tras reiniciar la app (otro proceso, nada en memoria) manda la misma clave', async () => {
    const claves: string[] = []
    await expect(conClave(crearIntento('cobros'), { monto: 10 }, (c) => { claves.push(c.claveIdempotencia); return falla() })).rejects.toThrow()
    expect(lista('u1', 'cobros')).toContain(claves[0])
    // Reinicio: el intento nuevo no tiene nada en memoria; solo el almacén puede devolver la clave.
    await conClave(crearIntento('cobros'), { monto: 10 }, (c) => { claves.push(c.claveIdempotencia); return Promise.resolve('ok') })
    expect(claves[1]).toBe(claves[0])
  })

  it('pasados 7 días se genera otra clave', () => {
    const ahora = jest.spyOn(Date, 'now').mockReturnValue(1_000_000)
    const primera = crearIntento('gastos').paraCuerpo({ monto: 10 })
    ahora.mockReturnValue(1_000_000 + 7 * DIA - 1)
    expect(crearIntento('gastos').paraCuerpo({ monto: 10 })).toBe(primera)
    ahora.mockReturnValue(1_000_000 + 7 * DIA)
    expect(crearIntento('gastos').paraCuerpo({ monto: 10 })).not.toBe(primera)
  })

  it('al terminar bien se borra del almacén: el próximo intento con el mismo cuerpo es otra clave', async () => {
    const claves: string[] = []
    const enviar = (c: { claveIdempotencia: string }) => { claves.push(c.claveIdempotencia); return Promise.resolve('ok') }
    await conClave(crearIntento('gastos'), { monto: 10 }, enviar)
    expect(lista('u1', 'gastos')).toBeUndefined()
    await conClave(crearIntento('gastos'), { monto: 10 }, enviar)
    expect(claves[1]).not.toBe(claves[0])
  })

  it('dos usuarios del mismo teléfono no comparten claves, y cada uno reencuentra la suya', () => {
    const deU1 = crearIntento('cobros').paraCuerpo({ monto: 10 })
    conUsuario('u2')
    const deU2 = crearIntento('cobros').paraCuerpo({ monto: 10 })
    expect(deU2).not.toBe(deU1)
    expect(lista('u2', 'cobros')).toContain(deU2)
    expect(lista('u2', 'cobros')).not.toContain(deU1)
    conUsuario('u1')
    expect(crearIntento('cobros').paraCuerpo({ monto: 10 })).toBe(deU1)
  })

  it('dos altas distintas (otro nombre) con el mismo cuerpo no comparten clave', () => {
    expect(crearIntento('gastos').paraCuerpo({ monto: 10 })).not.toBe(crearIntento('cobros').paraCuerpo({ monto: 10 }))
  })

  it('sin sesión no escribe nada en el almacén (queda en memoria, como antes)', () => {
    conUsuario(null)
    const intento = crearIntento('cobros')
    const clave = intento.paraCuerpo({ monto: 10 })
    expect(intento.paraCuerpo({ monto: 10 })).toBe(clave)
    expect(storage.getAllKeys().filter((k) => k.startsWith('idempotencia:'))).toEqual([])
  })

  it('el cuerpo no se guarda en claro: solo su huella y la clave', () => {
    crearIntento('cobros').paraCuerpo({ monto: 10, referencia: 'cheque 4455' })
    expect(lista('u1', 'cobros')).not.toContain('cheque 4455')
  })

  it('un cobro sin respuesta guardado por la versión anterior (lista sin nombre) reusa su clave tras la actualización', async () => {
    // La versión anterior guardaba todas las altas en `idempotencia:{usuario}:` (nombre por defecto ''): `crearIntento('')` escribe ahí.
    const vieja = crearIntento('').paraCuerpo({ monto: 10 }, '/cobros')
    expect(lista('u1', '')).toContain(vieja)

    const claves: string[] = []
    await conClave(crearIntento('RegistrarCobro'), { monto: 10 }, (c) => { claves.push(c.claveIdempotencia); return Promise.resolve('ok') }, '/cobros')

    expect(claves).toEqual([vieja])
    expect(lista('u1', '')).toBeUndefined()
    expect(crearIntento('RegistrarCobro').paraCuerpo({ monto: 10 }, '/cobros')).not.toBe(vieja)
  })

  it('si la app muere a mitad de traer la clave de la lista sin nombre, la clave no se pierde (MR-02)', () => {
    const vieja = crearIntento('').paraCuerpo({ monto: 10 }, '/cobros')
    // The process dies on the second write to this user's lists: only the first one reaches the store.
    const set = storage.set.bind(storage)
    const remove = storage.remove.bind(storage)
    let escrituras = 0
    const muereEnLaSegunda = (k: string) => {
      if (k.startsWith('idempotencia:u1:') && ++escrituras === 2) throw new Error('process killed')
    }
    jest.spyOn(storage, 'set').mockImplementation((k, v) => { muereEnLaSegunda(k); set(k, v) })
    jest.spyOn(storage, 'remove').mockImplementation((k) => { muereEnLaSegunda(k); return remove(k) })
    expect(() => crearIntento('RegistrarCobro').paraCuerpo({ monto: 10 }, '/cobros')).toThrow('process killed')
    jest.restoreAllMocks()

    // Reopened app: the retry sends the key of the attempt that got no answer, not a new one (that would be a double cobro).
    expect(crearIntento('RegistrarCobro').paraCuerpo({ monto: 10 }, '/cobros')).toBe(vieja)
  })

  it('«otro cobro» (terminar sin haber pedido la clave) descarta también la de la lista sin nombre: el cobro nuevo sale con otra clave', () => {
    const vieja = crearIntento('').paraCuerpo({ monto: 10 }, '/cobros')
    const intento = crearIntento('RegistrarCobro')

    intento.terminar({ monto: 10 }, '/cobros')

    expect(lista('u1', '')).toBeUndefined()
    expect(intento.paraCuerpo({ monto: 10 }, '/cobros')).not.toBe(vieja)
  })

  it('lo guardado ilegible no rompe: arranca de cero', () => {
    storage.set('idempotencia:u1:cobros', 'no es json')
    expect(crearIntento('cobros').paraCuerpo({ monto: 10 })).toMatch(/^mobile-/)
  })
})
