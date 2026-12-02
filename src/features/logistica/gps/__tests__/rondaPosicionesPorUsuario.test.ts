import { useAuthStore } from '@/features/auth/store/auth.store'
import { encolarPosiciones, leerPosiciones, quitarPosiciones } from '../colaPosiciones'
import { enviarPosicionesPendientes } from '../enviarPosiciones'

/**
 * MR-08 (audit 10): the GPS send round is per user, not one for the whole app. Rule (plan-mejoras-auditoria-10,
 * MR-08): "indexar enCurso por usuarioId": two users in a row on the same phone do not block each other.
 */
const mockPost = jest.fn()
jest.mock('@/core/api/client', () => ({
  ...jest.requireActual('@/core/api/client'),
  api: { post: (url: string, body?: unknown) => mockPost(url, body) },
}))

const posicion = (hojaDeRutaId: string, registradaEn: string) => ({ hojaDeRutaId, registradaEn, latitud: -34.6, longitud: -58.4 })
const enSesion = (id: string) => useAuthStore.setState({ user: { id } } as never)

beforeEach(() => {
  mockPost.mockReset()
  for (const u of ['u1', 'u2']) quitarPosiciones(u, leerPosiciones(u))
})

describe('rondas de envío de posiciones por usuario (MR-08)', () => {
  it('la ronda de otro usuario no espera ni recibe la ronda en curso del anterior', async () => {
    enSesion('u1')
    encolarPosiciones('u1', [posicion('h1', '2026-12-02T10:00:00Z')])
    encolarPosiciones('u2', [posicion('h2', '2026-12-02T10:05:00Z')])
    let soltarU1: (v: unknown) => void = () => {}
    mockPost.mockImplementationOnce(() => new Promise((r) => { soltarU1 = r }))
    const rondaU1 = enviarPosicionesPendientes('u1', jest.fn())

    enSesion('u2')
    mockPost.mockResolvedValueOnce({})
    expect(await enviarPosicionesPendientes('u2', jest.fn())).toBe('completa')
    expect(mockPost).toHaveBeenLastCalledWith('/api/v1/Logistica/hojas-ruta/h2/posiciones', expect.anything())
    expect(leerPosiciones('u2')).toEqual([])

    soltarU1({})
    await rondaU1
    expect(leerPosiciones('u1')).toEqual([])
  })

  it('dos pedidos de ronda del mismo usuario siguen compartiendo el envío: el lote sale una sola vez', async () => {
    enSesion('u1')
    encolarPosiciones('u1', [posicion('h1', '2026-12-02T10:00:00Z')])
    mockPost.mockResolvedValue({})
    await Promise.all([enviarPosicionesPendientes('u1', jest.fn()), enviarPosicionesPendientes('u1', jest.fn())])
    expect(mockPost).toHaveBeenCalledTimes(1)
  })
})
