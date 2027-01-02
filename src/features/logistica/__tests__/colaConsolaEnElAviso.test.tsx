import { act, renderHook } from '@testing-library/react-native'
import { useAuthStore } from '@/core/auth/store/auth.store'
import { useEnviosEnEspera } from '@/core/offline/colasEnDisco'
import { useSinMandar } from '@/features/cuenta/hooks/useSinMandar'
import { cambiarEstado, encolarAccion, leerCola, quitarDeCola } from '../cola/colaConsola'

const posponer = (clave: string) => ({ tipo: 'posponer' as const, clave, hojaDeRutaId: 'h1', paradaId: `p-${clave}`, cuerpo: { paradaId: `p-${clave}`, motivo: 'x' } })
const encolar = (usuarioId: string, clave: string) => encolarAccion(usuarioId, posponer(clave) as never)

describe('la cola de la consola en el aviso general (S10)', () => {
  afterEach(() => { for (const u of ['u1', 'u2']) for (const a of leerCola(u)) quitarDeCola(u, a.clave) })

  it('cuenta lo que espera en el disco del usuario, al momento, y no lo que quedó para revisar', () => {
    const { result } = renderHook(() => useEnviosEnEspera('u1', '/inventario/stock'))
    expect(result.current).toBe(0)
    act(() => { encolar('u1', 'a'); encolar('u1', 'b'); encolar('u2', 'c') })
    expect(result.current).toBe(2)
    act(() => cambiarEstado('u1', 'a', { tipo: 'revisar', mensaje: 'x' } as never))
    expect(result.current).toBe(1)
  })

  it('en la consola no se repite: su píldora ya lo dice', () => {
    encolar('u1', 'a')
    expect(renderHook(() => useEnviosEnEspera('u1', '/logistica/consola')).result.current).toBe(0)
  })

  it('separa lo que sale solo de lo que espera revisión', () => {
    useAuthStore.setState({ user: { id: 'u1', permissions: [] } as never })
    encolar('u1', 'a'); encolar('u1', 'b')
    cambiarEstado('u1', 'a', { tipo: 'revisar', mensaje: 'x' } as never)
    const { result } = renderHook(() => ({ salenSolas: useEnviosEnEspera('u1', '/'), sinMandar: useSinMandar() }))
    // 2 sin mandar: la que sale sola y la que espera revisión.
    expect(result.current.salenSolas).toBe(1)
    expect(result.current.sinMandar).toMatchObject({ reparto: 2, envios: 2, paraRevisar: true })
  })
})
