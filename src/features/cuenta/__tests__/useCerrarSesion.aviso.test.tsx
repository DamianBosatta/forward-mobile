/** «Sesión cerrada solo aquí» sale en la ventana de la app y no frena la salida (inventario, fila 7). */
import { Alert } from 'react-native'
import { act, renderHook } from '@testing-library/react-native'
import { AnfitrionDeAvisos, atrasDeAndroid, botonesDelAviso, enPlataforma, pasarPausa, tocarBoton, ventana } from '@/core/avisos/testing/avisosEnPrueba'
import { useAuthStore } from '@/core/auth/store/auth.store'
import { AVISO_SESION_NO_CERRADA_EN_TODOS } from '../api/cuenta'
import { useCerrarSesion } from '../hooks/useCerrarSesion'

const mockPost = jest.fn()
jest.mock('@/core/api/client', () => ({
  ...jest.requireActual('@/core/api/client'),
  setApiUrl: jest.fn(),
  api: { post: (url: string, body?: unknown) => mockPost(url, body) },
}))
const mockReplace = jest.fn()
jest.mock('expo-router', () => ({ useRouter: () => ({ replace: mockReplace }) }))
jest.mock('@/core/utils/haptics', () => ({ safeHaptics: { impact: jest.fn(), notification: jest.fn() } }))
jest.mock('@/features/notificaciones', () => ({ darDeBajaPushAntesDeSalir: jest.fn(async () => {}) }))

const TITULO = 'Sesión cerrada solo aquí'

/** El servidor no responde al cerrar: la salida en el teléfono se completa igual. */
async function cerrarSinServidor() {
  const { result } = renderHook(() => useCerrarSesion(), { wrapper: AnfitrionDeAvisos })
  await act(async () => { await result.current.cerrarSesion() })
}

beforeEach(() => {
  jest.useFakeTimers()
  jest.spyOn(Alert, 'alert').mockImplementation(() => {})
  mockPost.mockReset().mockRejectedValue(new Error('sin señal'))
  mockReplace.mockClear()
  useAuthStore.setState({ isAuthenticated: true, user: { id: 'u1' } } as never)
})
afterEach(() => {
  jest.useRealTimers()
  jest.restoreAllMocks()
})

describe('cerrar sesión sin el servidor en Android', () => {
  enPlataforma('android')

  it('avisa en la ventana de la app y sale sin esperar la respuesta', async () => {
    await cerrarSinServidor()
    expect(ventana().getByText(TITULO)).toBeTruthy()
    expect(ventana().getByText(AVISO_SESION_NO_CERRADA_EN_TODOS)).toBeTruthy()
    expect(botonesDelAviso()).toEqual(['OK'])
    expect(mockReplace.mock.calls).toEqual([['/login']])
    expect(useAuthStore.getState().isAuthenticated).toBe(false)
    expect(Alert.alert).not.toHaveBeenCalled()
  })

  it('«OK» solo cierra', async () => {
    await cerrarSinServidor()
    tocarBoton('OK')
    pasarPausa()
    expect(botonesDelAviso()).toEqual([])
    expect(mockReplace).toHaveBeenCalledTimes(1)
    expect(mockPost).toHaveBeenCalledTimes(1)
  })

  it('el atrás de Android no la cierra', async () => {
    await cerrarSinServidor()
    atrasDeAndroid()
    pasarPausa()
    expect(botonesDelAviso()).toEqual(['OK'])
    expect(mockReplace).toHaveBeenCalledTimes(1)
  })
})

describe('cerrar sesión sin el servidor en iPhone', () => {
  enPlataforma('ios')

  it('usa el aviso nativo con los mismos argumentos, sin ventana de la app', async () => {
    await cerrarSinServidor()
    expect((Alert.alert as jest.Mock).mock.calls).toEqual([[TITULO, AVISO_SESION_NO_CERRADA_EN_TODOS]])
    expect(botonesDelAviso()).toEqual([])
  })
})
