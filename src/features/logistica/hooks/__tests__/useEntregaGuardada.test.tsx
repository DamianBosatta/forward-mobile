import { act, renderHook } from '@testing-library/react-native'
import { ApiError } from '@/core/api/client'
import { useAuthStore } from '@/features/auth/store/auth.store'
import { descartarAccion, encolarAccion, leerCola, quitarDeCola, type DatosAccion } from '../../cola/colaConsola'
import { enviarPendientesConsola } from '../../cola/enviarConsola'
import { useEntregaGuardada } from '../useEntregaGuardada'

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

// F702: el aviso "guardada en el teléfono" cambia cuando la entrega sale de la cola (al vaciarse la cola, ya salió).
describe('useEntregaGuardada (F702)', () => {
  it('mientras espera en la cola está en el teléfono; al mandarse y vaciarse la cola pasa a enviada', async () => {
    encolarAccion(USUARIO, entrega('k-1', 'p1'), 1000)
    const { result } = renderHook(() => useEntregaGuardada('k-1'))
    expect(result.current).toBe('enElTelefono')
    mockPost.mockResolvedValue({})
    await act(async () => { await enviarPendientesConsola(USUARIO) })
    expect(leerCola(USUARIO)).toEqual([])
    expect(result.current).toBe('enviada')
  })

  it('si el servidor la rechaza queda para revisar (no se dice que se mandó)', async () => {
    encolarAccion(USUARIO, entrega('k-1', 'p1'), 1000)
    const { result } = renderHook(() => useEntregaGuardada('k-1'))
    mockPost.mockRejectedValue(new ApiError(409, 'La parada ya no admite cambios.', []))
    await act(async () => { await enviarPendientesConsola(USUARIO) })
    expect(result.current).toBe('paraRevisar')
  })

  it('rechazada y después descartada por el chofer no se muestra como enviada', async () => {
    encolarAccion(USUARIO, entrega('k-1', 'p1'), 1000)
    const { result } = renderHook(() => useEntregaGuardada('k-1'))
    mockPost.mockRejectedValue(new ApiError(409, 'La parada ya no admite cambios.', []))
    await act(async () => { await enviarPendientesConsola(USUARIO) })
    expect(result.current).toBe('paraRevisar')
    act(() => { descartarAccion(USUARIO, 'k-1') })
    expect(leerCola(USUARIO)).toEqual([])
    expect(result.current).toBe('descartada')
  })

  it('sigue en el teléfono mientras otra de la cola se manda antes; cambia recién cuando sale la suya', async () => {
    encolarAccion(USUARIO, entrega('k-1', 'p1'), 1000)
    encolarAccion(USUARIO, entrega('k-2', 'p2'), 2000)
    const { result } = renderHook(() => useEntregaGuardada('k-2'))
    mockPost.mockResolvedValueOnce({}).mockRejectedValueOnce(new TypeError('Network request failed'))
    await act(async () => { await enviarPendientesConsola(USUARIO) })
    expect(result.current).toBe('enElTelefono')
  })

  it('sin clave (la entrega no se guardó en el teléfono) no hay aviso', () => {
    const { result } = renderHook(() => useEntregaGuardada(null))
    expect(result.current).toBeNull()
  })
})
