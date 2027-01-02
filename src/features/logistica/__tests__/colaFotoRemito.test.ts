import { ApiError } from '@/core/api/client'
import { useAuthStore } from '@/core/auth/store/auth.store'
import { descartarAccion, encolarAccion, leerCola, quitarDeCola, type DatosAccion } from '../cola/colaConsola'
import { enviarPendientesConsola } from '../cola/enviarConsola'
import { existeFotoPendiente, guardarFotoPendiente } from '../cola/fotoPendiente'
import { armarEntrega, type FormEntrega } from '../consola/entrega'
import { razonConfirmar } from '../consola/pasosEntrega'

/**
 * MR-05, decision of the owner (2026-12-02): a delivery without payment needs the photo of the signed remito, and
 * without signal it could not be uploaded, so the delivery could not be closed. Now the photo is kept on the phone,
 * the delivery closes offline (queued like the others) and the photo uploads by itself when the signal comes back,
 * with retries. The photo is still mandatory: only its upload is deferred.
 */

const mockPost = jest.fn()
jest.mock('@/core/api/client', () => ({
  ...jest.requireActual('@/core/api/client'),
  api: { post: (url: string, body?: unknown, opciones?: unknown) => mockPost(url, body, opciones) },
}))
const mockArchivos = new Set<string>()
jest.mock('expo-file-system/legacy', () => ({
  documentDirectory: 'file:///docs/',
  makeDirectoryAsync: jest.fn(async () => undefined),
  copyAsync: jest.fn(async ({ to }: { from: string; to: string }) => { mockArchivos.add(to) }),
  getInfoAsync: jest.fn(async (uri: string) => ({ exists: mockArchivos.has(uri) })),
  deleteAsync: jest.fn(async (uri: string) => { mockArchivos.delete(uri) }),
}))

const USUARIO = 'u1'
const SUBIR = '/api/v1/Media/upload-entrega'
const ENTREGAR = '/api/v1/Logistica/hojas-ruta/h1/paradas/p1/entregar'
const URL_SUBIDA = 'https://r2.test/entregas/remito-1.jpg'
const rechazo = (status: number, mensaje: string, codigo?: string, data?: unknown) => new ApiError(status, mensaje, [], codigo as never, data)

/** A delivery without payment closed offline: its body has no `evidenciaUrl` yet, the photo is waiting on the phone. */
async function entregaConFotoEnCola(): Promise<string> {
  const foto = await guardarFotoPendiente('file:///cache/Camera/foto-1.jpg')
  encolarAccion(USUARIO, {
    tipo: 'entrega', clave: 'k-1', hojaDeRutaId: 'h1', paradaId: 'p1', clienteNombre: 'Abel',
    cuerpo: { claveIdempotencia: 'k-1', nombreReceptor: 'Marta' }, cobrado: 0, conDevolucion: false, fotoRemitoPendiente: foto,
  } as DatosAccion, 1000)
  return foto
}
const urls = () => mockPost.mock.calls.map(([u]) => u as string)
const cuerposDeEntrega = () => mockPost.mock.calls.filter(([u]) => u === ENTREGAR).map(([, b]) => b)

beforeEach(() => {
  useAuthStore.setState({ user: { id: USUARIO } } as never)
  mockPost.mockReset()
  mockArchivos.clear()
  for (const a of leerCola(USUARIO)) quitarDeCola(USUARIO, a.clave)
})

describe('remito photo queued for upload (MR-05)', () => {
  it('when the signal returns it uploads the photo first (60 s) and then sends the delivery with that URL; once acknowledged the photo leaves the phone', async () => {
    const foto = await entregaConFotoEnCola()
    mockPost.mockImplementation(async (url: string) => (url === SUBIR ? { url: URL_SUBIDA } : {}))

    expect(await enviarPendientesConsola(USUARIO)).toBe('completa')

    expect(urls()).toEqual([SUBIR, ENTREGAR])
    expect(mockPost.mock.calls[0][1]).toBeInstanceOf(FormData)
    expect(mockPost.mock.calls[0][2]).toMatchObject({ plazoMs: 60_000 })
    expect(cuerposDeEntrega()).toEqual([
      { claveIdempotencia: 'k-1', nombreReceptor: 'Marta', evidenciaUrl: URL_SUBIDA, resueltaEn: new Date(1000).toISOString() },
    ])
    expect(leerCola(USUARIO)).toEqual([])
    expect(await existeFotoPendiente(foto)).toBe(false)
  })

  it('an upload without signal keeps the delivery waiting, counts the attempt and does not send it; the retry uploads again with the same key', async () => {
    const foto = await entregaConFotoEnCola()
    mockPost.mockRejectedValueOnce(new TypeError('Network request failed'))

    expect(await enviarPendientesConsola(USUARIO)).toBe('sinSenal')

    expect(urls()).toEqual([SUBIR])
    const [a] = leerCola(USUARIO)
    expect(a.estado).toEqual({ tipo: 'esperando', intentos: 1, fallosDelTope: 0 })
    expect(a.cuerpo).toEqual({ claveIdempotencia: 'k-1', nombreReceptor: 'Marta' })
    expect(await existeFotoPendiente(foto)).toBe(true)

    mockPost.mockImplementation(async (url: string) => (url === SUBIR ? { url: URL_SUBIDA } : {}))
    expect(await enviarPendientesConsola(USUARIO)).toBe('completa')
    expect(urls()).toEqual([SUBIR, SUBIR, ENTREGAR])
    expect(cuerposDeEntrega()[0]).toMatchObject({ claveIdempotencia: 'k-1', evidenciaUrl: URL_SUBIDA })
  })

  it('with the photo uploaded and the delivery cut off, the retry does not upload it again and sends the same body with the same key', async () => {
    await entregaConFotoEnCola()
    mockPost.mockImplementation(async (url: string) => {
      if (url === SUBIR) return { url: URL_SUBIDA }
      throw new TypeError('Network request failed')
    })
    expect(await enviarPendientesConsola(USUARIO)).toBe('sinSenal')
    expect(leerCola(USUARIO)[0].estado).toMatchObject({ tipo: 'esperando', intentos: 1 })

    mockPost.mockImplementation(async (url: string) => (url === SUBIR ? { url: 'https://r2.test/otra.jpg' } : {}))
    expect(await enviarPendientesConsola(USUARIO)).toBe('completa')

    expect(urls()).toEqual([SUBIR, ENTREGAR, ENTREGAR])
    const [primero, segundo] = cuerposDeEntrega()
    expect(segundo).toEqual(primero)
    expect(segundo).toMatchObject({ claveIdempotencia: 'k-1', evidenciaUrl: URL_SUBIDA })
  })

  it('without the photo file on the phone the delivery is never sent without it: it stays for review', async () => {
    const foto = await entregaConFotoEnCola()
    mockArchivos.clear()
    const alFallar = jest.fn()

    expect(await enviarPendientesConsola(USUARIO, { alFallar })).toBe('completa')

    expect(mockPost).not.toHaveBeenCalled()
    const [a] = leerCola(USUARIO)
    expect(a.estado).toMatchObject({ tipo: 'revisar', mensaje: expect.stringMatching(/foto del remito/) })
    expect(a).toMatchObject({ fotoRemitoPendiente: foto })
    expect(alFallar).toHaveBeenCalled()
  })

  it('an upload the server rejects (4xx) leaves the delivery for review without sending it, and keeps the photo for Reintentar', async () => {
    const foto = await entregaConFotoEnCola()
    mockPost.mockRejectedValueOnce(rechazo(400, 'La imagen supera los 2 MB.'))

    expect(await enviarPendientesConsola(USUARIO)).toBe('completa')

    expect(urls()).toEqual([SUBIR])
    expect(leerCola(USUARIO)[0].estado).toEqual({ tipo: 'revisar', mensaje: 'La imagen supera los 2 MB.' })
    expect(await existeFotoPendiente(foto)).toBe(true)
  })

  it('S9: a stop somebody else already reported stays for review with its photo, until the driver discards it', async () => {
    const foto = await entregaConFotoEnCola()
    mockPost.mockImplementation(async (url: string) => {
      if (url === SUBIR) return { url: URL_SUBIDA }
      throw rechazo(409, 'La parada ya fue reportada.', 'ParadaYaReportada')
    })

    expect(await enviarPendientesConsola(USUARIO)).toBe('completa')

    expect(leerCola(USUARIO)[0].estado.tipo).toBe('revisar')
    expect(await existeFotoPendiente(foto)).toBe(true)
  })

  it('Descartar a delivery left for review removes its photo from the phone', async () => {
    const foto = await entregaConFotoEnCola()
    mockPost.mockRejectedValueOnce(rechazo(400, 'Archivo inválido.'))
    await enviarPendientesConsola(USUARIO)

    descartarAccion(USUARIO, 'k-1')

    expect(leerCola(USUARIO)).toEqual([])
    await new Promise((r) => setImmediate(r))
    expect(await existeFotoPendiente(foto)).toBe(false)
  })
})

describe('closing the delivery: the remito photo is still mandatory (MR-05)', () => {
  const sinFotos = { exigeFotoRemito: false, sinCobro: true, remitoUrl: null, remitoLocal: null, subiendo: false }

  it('without any photo a delivery without payment still says "Falta la foto del remito"', () => {
    expect(razonConfirmar(sinFotos)).toBe('Falta la foto del remito')
    expect(razonConfirmar({ ...sinFotos, sinCobro: false, exigeFotoRemito: true })).toBe('Falta la foto del remito')
  })

  it('a photo taken and waiting on the phone is enough to close it', () => {
    expect(razonConfirmar({ ...sinFotos, remitoLocal: 'remito-1.jpg' })).toBeNull()
    expect(razonConfirmar({ ...sinFotos, remitoUrl: URL_SUBIDA })).toBeNull()
  })

  it('the body never carries the local photo: evidenciaUrl stays empty until it is uploaded', () => {
    const f: FormEntrega = { receptor: '', observaciones: '', remitoUrl: null, remitoLocal: 'remito-1.jpg', lineas: [], devolucion: {} }
    const r = armarEntrega(f, { exigeFotoRemito: true, disponibles: {} })
    expect(r).toEqual({ entrega: expect.objectContaining({ evidenciaUrl: undefined }) })
    expect(armarEntrega({ ...f, remitoLocal: null }, { exigeFotoRemito: true, disponibles: {} })).toHaveProperty('error')
  })
})
