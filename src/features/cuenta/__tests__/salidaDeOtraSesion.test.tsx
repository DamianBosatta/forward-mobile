/**
 * Signing out waits for the push unregister and for the server. If that session closes by itself meanwhile and someone
 * signs in again, the old sign-out must not touch the new session: neither on the server nor on the phone. Real hook,
 * auth store and HTTP client; only the phone and the server are doubles.
 */
import '@/core/api/__testing__/xhrPorFetch'
import React from 'react'
import { Alert } from 'react-native'
import { act, renderHook } from '@testing-library/react-native'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { api, API_URL, setApiUrl } from '@/core/api/client'
import { useAuth } from '@/features/auth/hooks/useAuth'
import { useAuthStore } from '@/features/auth/store/auth.store'
import { useCerrarSesion } from '../hooks/useCerrarSesion'

const mockReplace = jest.fn()
jest.mock('expo-router', () => ({ useRouter: () => ({ replace: mockReplace }) }))
jest.mock('@/core/utils/haptics', () => ({ safeHaptics: { impact: jest.fn(), notification: jest.fn(), selection: jest.fn() } }))
jest.mock('@sentry/react-native', () => ({
  captureException: jest.fn(), captureMessage: jest.fn(), addBreadcrumb: jest.fn(), setUser: jest.fn(), setTag: jest.fn(), setContext: jest.fn(),
}))
const mockBajaPush = jest.fn()
jest.mock('@/features/notificaciones', () => ({ darDeBajaPushAntesDeSalir: () => mockBajaPush() }))

const SERVIDOR = API_URL
const OTRO_SERVIDOR = 'http://otro.test'
const json = (status: number, cuerpo: unknown) =>
  new Response(JSON.stringify(cuerpo), { status, headers: { 'Content-Type': 'application/json' } })
const asentar = async () => { for (let i = 0; i < 30; i++) await act(async () => { await Promise.resolve() }) }
const wrapper = ({ children }: { children: React.ReactNode }) => <QueryClientProvider client={new QueryClient()}>{children}</QueryClientProvider>

let servidor: (url: string) => Promise<Response> | Response
/** The token each server sign-out went out with. */
let salidas: (string | null)[]
let alerta: jest.SpyInstance

const normal = (quien: string) => (url: string) => {
  if (url.includes('/connect/token')) return json(200, { access_token: `tok-${quien}`, refresh_token: `r-${quien}` })
  return url.includes('/Sessions/logout') ? json(200, {}) : json(200, { id: quien, username: quien, permissions: [], roles: [] })
}
const vencida = (url: string) => (url.includes('/connect/token') ? json(400, { error: 'invalid_grant' }) : json(401, {}))

const ingresar = async (quien: string) => {
  servidor = normal(quien)
  const { result } = renderHook(() => useAuth(), { wrapper })
  await act(async () => { expect(await result.current.login(quien, 'x')).toBe(true) })
}
/** A background request finds out that the session is over. */
const seCierraSola = async () => {
  servidor = vencida
  await api.get('/api/v1/cosa').catch(() => {})
  await asentar()
  expect(useAuthStore.getState().isAuthenticated).toBe(false)
}

type Salida = ReturnType<typeof useCerrarSesion>
const empezar = async (salir: (s: Salida) => Promise<void>) => {
  const { result } = renderHook(() => useCerrarSesion(), { wrapper })
  let fin: Promise<void> = Promise.resolve()
  act(() => { fin = salir(result.current) })
  await asentar()
  return { terminar: async (soltar: () => void) => { await act(async () => { soltar(); await fin }); await asentar() } }
}
/** The server sign-out stays unanswered until `contestar`. */
const retenerSalida = () => {
  let contestar: (r: Response) => void = () => {}
  servidor = (url) => (url.includes('/Sessions/logout') ? new Promise<Response>((r) => { contestar = r }) : json(200, {}))
  return (status: number) => contestar(json(status, {}))
}
const retenerBajaPush = () => {
  let soltar: () => void = () => {}
  mockBajaPush.mockReturnValueOnce(new Promise<void>((r) => { soltar = r }))
  return () => soltar()
}

const sigueBeto = () => {
  expect(useAuthStore.getState()).toMatchObject({ isAuthenticated: true, accessToken: 'tok-beto', user: { id: 'beto' } })
  expect(API_URL).toBe(SERVIDOR)
  expect(mockReplace).not.toHaveBeenCalled()
  expect(alerta).not.toHaveBeenCalled()
}

beforeEach(async () => {
  jest.clearAllMocks()
  mockBajaPush.mockResolvedValue(undefined)
  alerta = jest.spyOn(Alert, 'alert').mockImplementation(() => {})
  salidas = []
  useAuthStore.getState().logout()
  global.fetch = jest.fn(async (url: string, init?: RequestInit) => {
    if (url.includes('/Sessions/logout')) salidas.push(new Headers(init?.headers).get('Authorization'))
    return servidor(url)
  }) as never
  await ingresar('ana')
})
afterEach(async () => { await setApiUrl(SERVIDOR) })

const SALIDAS: [string, (s: Salida) => Promise<void>][] = [
  ['signing out', (s) => s.cerrarSesion()],
  ['changing server', (s) => s.cambiarDeServidor(OTRO_SERVIDOR)],
]

describe.each(SALIDAS)('%s, and someone else signs in before it ends', (_nombre, salir) => {
  it.each([200, 500])('during the server sign-out (it ends with %s): the new session stays open', async (status) => {
    const contestar = retenerSalida()
    const { terminar } = await empezar(salir)
    expect(salidas).toEqual(['Bearer tok-ana'])
    await seCierraSola()
    await ingresar('beto')
    await terminar(() => contestar(status))
    sigueBeto()
    expect(salidas).toEqual(['Bearer tok-ana'])
  })

  it('during the push unregister: the new session is not revoked on the server either', async () => {
    const soltar = retenerBajaPush()
    const { terminar } = await empezar(salir)
    await seCierraSola()
    await ingresar('beto')
    await terminar(soltar)
    expect(salidas).toEqual([])
    sigueBeto()
  })
})

describe.each(SALIDAS)('%s, with nobody else signing in', (nombre, salir) => {
  const destino = nombre === 'changing server' ? OTRO_SERVIDOR : SERVIDOR
  const quedaAfuera = () => {
    expect(useAuthStore.getState()).toMatchObject({ isAuthenticated: false, accessToken: null })
    expect(API_URL).toBe(destino)
    expect(mockReplace).toHaveBeenCalledWith('/login')
  }

  it.each([[200, 0], [500, 1]])('the server answers %s: it closes on the phone, with %s warnings', async (status, avisos) => {
    const contestar = retenerSalida()
    const { terminar } = await empezar(salir)
    await terminar(() => contestar(status))
    quedaAfuera()
    expect(salidas).toEqual(['Bearer tok-ana'])
    expect(alerta).toHaveBeenCalledTimes(avisos)
  })

  it('the session closes by itself during the push unregister: no sign-out without a token, and it says so', async () => {
    const soltar = retenerBajaPush()
    const { terminar } = await empezar(salir)
    await seCierraSola()
    await terminar(soltar)
    quedaAfuera()
    expect(salidas).toEqual([])
    expect(alerta).toHaveBeenCalledWith('Sesión cerrada solo aquí', expect.stringContaining('no se pudo cerrar en los demás dispositivos'))
  })
})
