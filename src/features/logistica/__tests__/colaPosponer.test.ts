import { ApiError } from '@/core/api/client'
import { storage } from '@/core/utils/storage'
import { TOPE_DE_INTENTOS } from '@/core/utils/colasSinSenal'
import { useAuthStore } from '@/features/auth/store/auth.store'
import type { ParadaCobro } from '@/features/cobros/paradaCobro'
import type { ParadaDto } from '@/libs/api-client/types'
import { cambiarEstado, encolarAccion, leerCola, quitarDeCola, resuelveParada, type DatosAccion } from '../cola/colaConsola'
import { conAccionesCobroEnCola, conAccionesEnCola } from '../cola/conAccionesEnCola'
import { encolarPosponer } from '../cola/encolarPosponer'
import { enviarPendientesConsola } from '../cola/enviarConsola'
import { queEs } from '../cola/PildoraColaConsola'

/**
 * "Volver más tarde" reaches the office: it goes through the same offline queue as everything else the driver reports,
 * but it resolves nothing. It never blocks, replaces or hides a delivery or a collection, and nobody has to review it.
 */

const mockPost = jest.fn()
jest.mock('@/core/api/client', () => ({
  ...jest.requireActual('@/core/api/client'),
  api: { post: (url: string, body?: unknown) => mockPost(url, body) },
}))

const USUARIO = 'u1'
const HOJA = '/api/v1/Logistica/hojas-ruta/h1'
const TOQUE = Date.UTC(2026, 11, 9, 15, 30, 12, 345)
const posponer = (o: Partial<Parameters<typeof encolarPosponer>[1]> = {}, ahora = TOQUE) =>
  encolarPosponer(USUARIO, { hojaDeRutaId: 'h1', paradaId: 'p1', clienteNombre: 'Abel', deCobro: false, ...o }, ahora)
const entrega = (o: Partial<DatosAccion> = {}): DatosAccion => ({
  tipo: 'entrega', clave: 'k-e', hojaDeRutaId: 'h1', paradaId: 'p1', clienteNombre: 'Abel',
  cuerpo: { claveIdempotencia: 'k-e' }, cobrado: 0, conDevolucion: false, ...o,
} as DatosAccion)
const cobro = (): DatosAccion => ({
  tipo: 'cobroParada', clave: 'k-c', hojaDeRutaId: 'h1', paradaId: 'pc1', clienteNombre: 'Don Pepe',
  cuerpo: { claveIdempotencia: 'k-c', lineas: [] }, cobrado: 100,
})
const rechazo = (status: number, codigo?: string) => new ApiError(status, 'rechazado', [], codigo as never)
const sinRed = () => new TypeError('Network request failed')
const urls = () => mockPost.mock.calls.map(([u]) => (u as string).replace(HOJA, ''))

beforeEach(() => {
  useAuthStore.setState({ user: { id: USUARIO } } as never)
  mockPost.mockReset()
  for (const a of leerCola(USUARIO)) quitarDeCola(USUARIO, a.clave)
  storage.remove(`consola-sin-senal:${USUARIO}`)
})

describe('what goes to the server', () => {
  it.each([
    ['delivery', false, 'p1', '/paradas/p1/posponer'],
    ['collection', true, 'pc1', '/paradas-cobro/pc1/posponer'],
  ])('a %s stop goes to its own route with only its key and the time of the tap, and leaves the queue', async (_que, deCobro, paradaId, ruta) => {
    mockPost.mockResolvedValue('id')
    const a = posponer({ deCobro, paradaId })
    const alEnviar = jest.fn()
    await expect(enviarPendientesConsola(USUARIO, { alEnviar })).resolves.toBe('completa')
    expect(mockPost).toHaveBeenCalledTimes(1)
    expect(a.clave).toBeTruthy()
    expect(mockPost).toHaveBeenCalledWith(`${HOJA}${ruta}`, { claveIdempotencia: a.clave, pasoEn: '2026-12-09T15:30:12.345Z' })
    expect(leerCola(USUARIO)).toEqual([])
    expect(alEnviar).toHaveBeenCalledWith('h1')
  })

  it('each tap is a new action with its own key', () => {
    const primera = posponer()
    const segunda = posponer({}, TOQUE + 60_000)
    expect(primera.clave).not.toBe(segunda.clave)
    expect(leerCola(USUARIO)).toHaveLength(2)
  })

  it('a retry sends exactly the same key and time, also after the app restarts', async () => {
    mockPost.mockRejectedValueOnce(sinRed()).mockRejectedValueOnce(rechazo(503)).mockResolvedValue('id')
    posponer()
    await enviarPendientesConsola(USUARIO)
    const guardado = storage.getString(`consola-sin-senal:${USUARIO}`) as string
    storage.set(`consola-sin-senal:${USUARIO}`, guardado)
    await enviarPendientesConsola(USUARIO)
    await enviarPendientesConsola(USUARIO)
    expect(mockPost).toHaveBeenCalledTimes(3)
    expect(mockPost.mock.calls[1]).toEqual(mockPost.mock.calls[0])
    expect(mockPost.mock.calls[2]).toEqual(mockPost.mock.calls[0])
    expect(leerCola(USUARIO)).toEqual([])
  })
})

describe('when the server does not take it', () => {
  it.each([
    ['the stop was already reported', 409, 'ParadaYaReportada'],
    ['the trip is not on the road', 409, 'ViajeNoEnCursoParaReportar'],
    ['the collection trip is not on the road', 409, 'ParadaCobroSinViajeEnCurso'],
    ['the key has another body', 409, 'ClaveIdempotenciaConOtroCuerpo'],
    ['invalid', 400, 'Validacion'],
    ['no permission', 403, 'SinPermiso'],
    ['the stop is gone', 404, 'NoEncontrado'],
    ['the server does not have the route yet', 404, undefined],
  ])('%s: it is dropped without bothering the driver and the next action goes out in the same round', async (_caso, status, codigo) => {
    mockPost.mockRejectedValueOnce(rechazo(status, codigo)).mockResolvedValue({})
    posponer({}, 1000)
    encolarAccion(USUARIO, entrega(), 2000)
    const alFallar = jest.fn()
    await expect(enviarPendientesConsola(USUARIO, { alFallar })).resolves.toBe('completa')
    expect(urls()).toEqual(['/paradas/p1/posponer', '/paradas/p1/entregar'])
    expect(leerCola(USUARIO)).toEqual([])
    expect(alFallar).not.toHaveBeenCalled()
  })

  it('no network: it waits and is not counted towards the cap', async () => {
    mockPost.mockRejectedValue(sinRed())
    posponer()
    for (let i = 0; i < TOPE_DE_INTENTOS + 2; i++) await expect(enviarPendientesConsola(USUARIO)).resolves.toBe('sinSenal')
    expect(leerCola(USUARIO)).toEqual([expect.objectContaining({ estado: expect.objectContaining({ tipo: 'esperando', fallosDelTope: 0 }) })])
  })

  it('the server fails on it: the other stops go out in the same round; the delivery of its own stop waits behind, in order', async () => {
    mockPost.mockImplementation((u: string) => (u.endsWith('/posponer') ? Promise.reject(rechazo(500)) : Promise.resolve({})))
    posponer({}, 1000)
    encolarAccion(USUARIO, entrega(), 2000)
    encolarAccion(USUARIO, cobro(), 3000)
    // `sinSenal`: something is still waiting, so the sender schedules another round.
    await expect(enviarPendientesConsola(USUARIO)).resolves.toBe('sinSenal')
    expect(urls()).toEqual(['/paradas/p1/posponer', '/paradas-cobro/pc1/cobrar'])
    expect(leerCola(USUARIO)).toEqual([
      expect.objectContaining({ tipo: 'posponer', estado: { tipo: 'esperando', intentos: 1, fallosDelTope: 1 } }),
      expect.objectContaining({ tipo: 'entrega', estado: { tipo: 'esperando', intentos: 0 } }),
    ])
  })

  it('at the cap it is dropped: it never asks the driver for a review', async () => {
    mockPost.mockRejectedValue(rechazo(500))
    const a = posponer()
    cambiarEstado(USUARIO, a.clave, { tipo: 'esperando', intentos: TOPE_DE_INTENTOS - 1, fallosDelTope: TOPE_DE_INTENTOS - 1 })
    const alFallar = jest.fn()
    await enviarPendientesConsola(USUARIO, { alFallar })
    expect(leerCola(USUARIO)).toEqual([])
    expect(alFallar).not.toHaveBeenCalled()
  })

  it('still true: a delivery that the server fails on ends the round and, at the cap, is left for review', async () => {
    mockPost.mockRejectedValue(rechazo(500))
    encolarAccion(USUARIO, entrega(), 1000)
    encolarAccion(USUARIO, cobro(), 2000)
    await expect(enviarPendientesConsola(USUARIO)).resolves.toBe('sinSenal')
    expect(urls()).toEqual(['/paradas/p1/entregar'])
    for (let i = 1; i < TOPE_DE_INTENTOS; i++) await enviarPendientesConsola(USUARIO)
    expect(leerCola(USUARIO)[0]).toMatchObject({ tipo: 'entrega', estado: { tipo: 'revisar' } })
  })
})

describe('it resolves nothing', () => {
  it('a waiting postponement leaves the delivery and the collection pending in the list', () => {
    posponer()
    posponer({ deCobro: true, paradaId: 'pc1' })
    const entregas = [{ id: 'p1', estado: 1 }] as ParadaDto[]
    const cobros = [{ id: 'pc1', estado: 1 }] as ParadaCobro[]
    expect(conAccionesEnCola(entregas, leerCola(USUARIO))).toEqual(entregas)
    expect(conAccionesCobroEnCola(cobros, leerCola(USUARIO))).toEqual(cobros)
  })

  it('it neither replaces nor is replaced by a delivery or a collection of the same stop left for review', () => {
    encolarAccion(USUARIO, entrega(), 1000)
    encolarAccion(USUARIO, cobro(), 2000)
    cambiarEstado(USUARIO, 'k-e', { tipo: 'revisar', mensaje: 'x' })
    cambiarEstado(USUARIO, 'k-c', { tipo: 'revisar', mensaje: 'x' })
    posponer({}, 3000)
    posponer({ deCobro: true, paradaId: 'pc1' }, 4000)
    expect(leerCola(USUARIO).map((a) => a.tipo)).toEqual(['entrega', 'cobroParada', 'posponer', 'posponer'])
  })

  it('only the actions that resolve a stop count as such', () => {
    expect(resuelveParada(posponer())).toBe(false)
    expect(resuelveParada(entrega())).toBe(true)
    expect(resuelveParada(cobro())).toBe(true)
    expect(resuelveParada({ tipo: 'noEntrega' })).toBe(true)
    expect(resuelveParada({ tipo: 'noCobroParada' })).toBe(true)
  })

  it('the list of the pill names it as the button does', () => {
    expect(queEs(posponer())).toBe('Volver más tarde')
  })
})

it('a queue saved by the previous version still loads and goes out, with the postponement behind it', async () => {
  mockPost.mockResolvedValue({})
  const vieja = [
    { ...entrega(), encoladaEn: 1000, estado: { tipo: 'esperando', intentos: 3 } },
    { tipo: 'noCobroParada', clave: 'no-cobrada:pc2', hojaDeRutaId: 'h1', paradaId: 'pc2', clienteNombre: 'K', cuerpo: { motivo: 'NoPago' }, encoladaEn: 2000, estado: { tipo: 'revisar', mensaje: 'x' } },
  ]
  storage.set(`consola-sin-senal:${USUARIO}`, JSON.stringify(vieja))
  expect(leerCola(USUARIO)).toEqual(vieja)
  posponer({ paradaId: 'p2' })
  await enviarPendientesConsola(USUARIO)
  expect(urls()).toEqual(['/paradas/p1/entregar', '/paradas/p2/posponer'])
  expect(leerCola(USUARIO)).toEqual([vieja[1]])
})
