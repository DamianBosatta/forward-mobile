import { useAuthStore } from '@/features/auth/store/auth.store'
import { encolarAccion, leerCola, quitarDeCola, type DatosAccion } from '@/features/logistica/cola/colaConsola'
import { enviarPendientesConsola } from '@/features/logistica/cola/enviarConsola'

const mockPost = jest.fn()
jest.mock('@/core/api/client', () => ({
  ...jest.requireActual('@/core/api/client'),
  api: { post: (url: string, body?: unknown) => mockPost(url, body) },
}))

const USUARIO = 'u1'
const entrega = (clave: string, paradaId: string): DatosAccion => ({
  tipo: 'entrega', clave, hojaDeRutaId: 'h1', paradaId, clienteNombre: 'Almacén Don Pepe',
  cuerpo: { claveIdempotencia: clave, nombreReceptor: 'Marta' }, cobrado: 1000, conDevolucion: false,
} as DatosAccion)

beforeEach(() => {
  useAuthStore.setState({ user: { id: USUARIO } } as never)
  mockPost.mockReset()
  for (const a of leerCola(USUARIO)) quitarDeCola(USUARIO, a.clave)
})

// F503: las entregas de una misma hoja de ruta guardadas en el teléfono salen de a una, en orden y sin duplicarse.
describe('cola de la consola: entregas de la misma hoja en fila (F503)', () => {
  it('manda una por vez en orden de llegada, cada una una sola vez y con su clave, aunque se pidan dos rondas a la vez', async () => {
    encolarAccion(USUARIO, entrega('k-1', 'p1'), 1000)
    encolarAccion(USUARIO, entrega('k-2', 'p2'), 2000)
    encolarAccion(USUARIO, entrega('k-3', 'p3'), 3000)
    let enVuelo = 0
    let maximo = 0
    mockPost.mockImplementation(async () => {
      enVuelo++
      maximo = Math.max(maximo, enVuelo)
      await new Promise((r) => setTimeout(r, 5))
      enVuelo--
      return {}
    })

    const [a, b] = await Promise.all([enviarPendientesConsola(USUARIO), enviarPendientesConsola(USUARIO)])

    expect(a).toBe('completa')
    expect(b).toBe('completa')
    expect(maximo).toBe(1)
    expect(mockPost.mock.calls.map(([url, cuerpo]) => [url, (cuerpo as { claveIdempotencia: string }).claveIdempotencia])).toEqual([
      ['/api/v1/Logistica/hojas-ruta/h1/paradas/p1/entregar', 'k-1'],
      ['/api/v1/Logistica/hojas-ruta/h1/paradas/p2/entregar', 'k-2'],
      ['/api/v1/Logistica/hojas-ruta/h1/paradas/p3/entregar', 'k-3'],
    ])
    expect(leerCola(USUARIO)).toEqual([])
  })
})
