import { ApiError } from '@/core/api/client'
import { useAuthStore } from '@/core/auth/store/auth.store'
import { TOPE_DE_INTENTOS } from '@/core/utils/colasSinSenal'
import { encolarAccion, leerCola, quitarDeCola, type DatosAccion } from '../cola/colaConsola'
import { enviarPendientesConsola } from '../cola/enviarConsola'

const mockPost = jest.fn()
jest.mock('@/core/api/client', () => ({
  ...jest.requireActual('@/core/api/client'),
  api: { post: (url: string, body?: unknown) => mockPost(url, body) },
}))

const U = 'u1'
const entrega = {
  tipo: 'entrega', clave: 'k-1', hojaDeRutaId: 'h1', paradaId: 'p1', clienteNombre: 'Alem 3669',
  cuerpo: { claveIdempotencia: 'k-1', nombreReceptor: 'Marta' }, cobrado: 160000, conDevolucion: true,
} as unknown as DatosAccion
const noEntrega = {
  tipo: 'noEntrega', clave: 'k-2', hojaDeRutaId: 'h1', paradaId: 'p2', clienteNombre: 'Alem 3670',
  cuerpo: { entregado: false, motivoRechazo: 'Cerrado', claveIdempotencia: 'k-2' },
} as unknown as DatosAccion
const rechazo = (s: number, codigo?: string, data?: unknown) => new ApiError(s, 'rechazo', [], codigo as never, data)

beforeEach(() => {
  useAuthStore.setState({ user: { id: U } } as never)
  mockPost.mockReset()
  for (const a of leerCola(U)) quitarDeCola(U, a.clave)
})

// Los otros códigos y los 5xx con el contador sembrado ya se prueban en `colaConsola.test.ts`.
describe.each([['entrega', entrega], ['noEntrega', noEntrega]] as const)('S9: %s', (_n, a) => {
  it.each(['Duplicado', 'EstadoInvalido'])('409 %s: queda para revisar, entera, y no sale más sola', async (codigo) => {
    encolarAccion(U, a)
    mockPost.mockRejectedValue(rechazo(409, codigo))
    for (let i = 0; i < 4; i++) await enviarPendientesConsola(U)
    expect(mockPost).toHaveBeenCalledTimes(1)
    expect(leerCola(U)).toHaveLength(1)
    expect(leerCola(U)[0]).toMatchObject({ ...a, estado: { tipo: 'revisar' } })
  })

  it.each([502, 504])('%i sin fin: se corta en el tope, con la misma clave, y queda guardada', async (s) => {
    encolarAccion(U, a)
    mockPost.mockRejectedValue(rechazo(s))
    for (let i = 0; i < TOPE_DE_INTENTOS + 15; i++) await enviarPendientesConsola(U)
    const [q] = leerCola(U)
    expect(q).toMatchObject(a)
    expect(new Set(mockPost.mock.calls.map((c) => JSON.stringify(c[1]))).size).toBe(1)
    expect(mockPost.mock.calls.length).toBeLessThanOrEqual(TOPE_DE_INTENTOS)
    expect(q.estado.tipo).toBe('revisar')
  })
})
