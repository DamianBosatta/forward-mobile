import { useAuthStore } from '@/features/auth/store/auth.store'
import { encolarAccion, leerCola, quitarDeCola, type DatosAccion } from '../colaConsola'
import { enviarPendientesConsola } from '../enviarConsola'

/**
 * MR-08 (audit 10): the send round is per user, not one for the whole app. Rule (plan-mejoras-auditoria-10, MR-08):
 * "indexar enCurso por usuarioId": two users in a row on the same phone do not block each other.
 */
const mockPost = jest.fn()
jest.mock('@/core/api/client', () => ({
  ...jest.requireActual('@/core/api/client'),
  api: { post: (url: string, body?: unknown) => mockPost(url, body) },
}))

const entregaDe = (clave: string, paradaId: string): DatosAccion => ({
  tipo: 'entrega', clave, hojaDeRutaId: 'h1', paradaId, clienteNombre: 'Cliente',
  cuerpo: { claveIdempotencia: clave, nombreReceptor: 'Marta' }, cobrado: 0, conDevolucion: false,
} as DatosAccion)
const enSesion = (id: string) => useAuthStore.setState({ user: { id } } as never)

beforeEach(() => {
  mockPost.mockReset()
  for (const u of ['u1', 'u2']) for (const a of leerCola(u)) quitarDeCola(u, a.clave)
})

describe('rondas de envío de la consola por usuario (MR-08)', () => {
  it('la ronda de otro usuario no espera ni recibe la ronda en curso del anterior', async () => {
    enSesion('u1')
    encolarAccion('u1', entregaDe('k-u1', 'p1'))
    encolarAccion('u2', entregaDe('k-u2', 'p2'))
    let soltarU1: (v: unknown) => void = () => {}
    mockPost.mockImplementationOnce(() => new Promise((r) => { soltarU1 = r }))
    const rondaU1 = enviarPendientesConsola('u1')

    // Cambio de sesión en medio de la ronda de u1.
    enSesion('u2')
    mockPost.mockResolvedValueOnce({})
    expect(await enviarPendientesConsola('u2')).toBe('completa')
    expect(mockPost).toHaveBeenLastCalledWith('/api/v1/Logistica/hojas-ruta/h1/paradas/p2/entregar', expect.objectContaining({ claveIdempotencia: 'k-u2' }))
    expect(leerCola('u2')).toEqual([])

    soltarU1({})
    await rondaU1
    expect(leerCola('u1')).toEqual([])
  })

  it('dos pedidos de ronda del mismo usuario siguen compartiendo el envío: la acción sale una sola vez', async () => {
    enSesion('u1')
    encolarAccion('u1', entregaDe('k-u1', 'p1'))
    mockPost.mockResolvedValue({})
    const [a, b] = await Promise.all([enviarPendientesConsola('u1'), enviarPendientesConsola('u1')])
    expect(a).toBe('completa')
    expect(b).toBe('completa')
    expect(mockPost).toHaveBeenCalledTimes(1)
  })
})
