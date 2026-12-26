/**
 * The fingerprint across sign-in, refresh and sign-out, with the real login screen, hook, stores and HTTP client; only
 * the phone and the server are doubles. Rules: one sign-in at a time; a forced logout deletes only the permission that
 * session was opened with; only `invalid_grant` spends a permission; a permission not revoked yet is revoked later.
 */
jest.mock('expo-secure-store', () => {
  const store = new Map<string, string>()
  return {
    __store: store,
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => { store.set(k, v) },
    getItemAsync: async (k: string) => store.get(k) ?? null,
    setItemAsync: async (k: string, v: string) => { store.set(k, v) },
    deleteItemAsync: async (k: string) => { store.delete(k) },
  }
})
const mockSecure: Map<string, string> = jest.requireMock('expo-secure-store').__store
jest.mock('expo-local-authentication', () => ({ hasHardwareAsync: async () => true, isEnrolledAsync: async () => true }))
jest.mock('@sentry/react-native', () => ({
  captureException: jest.fn(), captureMessage: jest.fn(), addBreadcrumb: jest.fn(), setUser: jest.fn(), setTag: jest.fn(), setContext: jest.fn(),
}))
const mockReplace = jest.fn()
jest.mock('expo-router', () => ({
  useRouter: () => ({ replace: mockReplace }), useSegments: () => ['(tabs)'], useRootNavigationState: () => ({ key: 'raiz' }),
}))
jest.mock('@/core/utils/haptics', () => ({ safeHaptics: { impact: jest.fn(), notification: jest.fn(), selection: jest.fn() } }))
jest.mock('@react-native-community/netinfo', () => ({ __esModule: true, default: { addEventListener: () => () => {} } }))

import '@/core/api/__testing__/xhrPorFetch'
import React from 'react'
import { act, fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react-native'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import LoginScreen from '../../../../app/login'
import { useAuthGuard } from '../../../../hooks/useAuthGuard'
import { api } from '@/core/api/client'
import { storage } from '@/core/utils/storage'
import { useCerrarSesion } from '@/features/cuenta/hooks/useCerrarSesion'
import { useAuth, type ResultadoDeHuella } from '../hooks/useAuth'
import { cerrarSesion, conectarCierreDeSesion } from '../lib/cerrarSesion'
import { activarHuella, apagarHuella } from '../lib/permisoDeHuella'
import { useAuthStore } from '../store/auth.store'
import { useOfertaDeHuella } from '../store/ofertaDeHuella.store'
import { getBiometricChoice, getBiometricChoiceFor, savePermission } from '../utils/biometrics'

const PERMISO = 'forward_biometric_permiso'
const DE_ANA = { id: 'p-1', permiso: 'S1', usuario: 'ana', venceEn: '' }

const json = (status: number, cuerpo: unknown) =>
  new Response(typeof cuerpo === 'string' ? cuerpo : JSON.stringify(cuerpo), { status, headers: { 'Content-Type': 'application/json' } })
const perfil = (id: string) => json(200, { id, username: id, email: `${id}@forward.test`, permissions: [], roles: [] })
const sinRed = () => { throw new TypeError('Network request failed') }
const asentar = async () => { for (let i = 0; i < 30; i++) await act(async () => { await Promise.resolve() }) }

let pedidos: string[] = []
let servidor: (url: string, init?: RequestInit) => Promise<Response> | Response
const canjes = () => pedidos.filter((p) => p.includes('/connect/token')).length
const anulaciones = () => pedidos.filter((p) => p.startsWith('DELETE'))
const tokenDe = (init?: RequestInit) => JSON.stringify(init?.headers ?? {})

const wrapper = ({ children }: { children: React.ReactNode }) => <QueryClientProvider client={new QueryClient()}>{children}</QueryClientProvider>
const montarAuth = () => renderHook(() => useAuth(), { wrapper }).result

beforeEach(() => {
  for (const k of [...mockSecure.keys()]) if (k.startsWith('forward_biometric')) mockSecure.delete(k)
  for (const k of storage.getAllKeys()) if (k.startsWith('huella')) storage.remove(k)
  pedidos = []
  mockReplace.mockClear()
  useAuthStore.getState().logout()
  useOfertaDeHuella.getState().descartar()
  global.fetch = jest.fn(async (url: string, init?: RequestInit) => {
    pedidos.push(`${init?.method ?? 'GET'} ${String(url).replace(/^https?:\/\/[^/]+/, '').split('?')[0]}`)
    return servidor(String(url), init)
  }) as never
})

describe('one sign-in at a time', () => {
  it('a double tap on "Entrar con huella" exchanges the permission once', async () => {
    await savePermission(DE_ANA)
    servidor = (url) => (url.includes('/connect/token') ? json(200, { access_token: 'a', refresh_token: 'r' }) : perfil('ana'))
    render(<LoginScreen />, { wrapper })
    const boton = await screen.findByRole('button', { name: 'Entrar con huella' })
    fireEvent.press(boton)
    fireEvent.press(boton)
    await asentar()
    expect(canjes()).toBe(1)
    expect(mockReplace).toHaveBeenCalledTimes(1)
  })

  it('a double "go" on the keyboard signs in once', async () => {
    servidor = (url) => (url.includes('/connect/token') ? json(200, { access_token: 'a', refresh_token: 'r' }) : perfil('ana'))
    render(<LoginScreen />, { wrapper })
    fireEvent.changeText(screen.getByLabelText('Usuario o email'), 'ana')
    fireEvent.changeText(screen.getByLabelText('Contraseña'), 'claveA')
    fireEvent(screen.getByLabelText('Contraseña'), 'submitEditing')
    fireEvent(screen.getByLabelText('Contraseña'), 'submitEditing')
    await asentar()
    expect(canjes()).toBe(1)
  })

  it('keyboard "go" as B while A\'s fingerprint is being exchanged: only A signs in, with no orphan session', async () => {
    await savePermission(DE_ANA)
    let soltar: (r: Response) => void = () => {}
    servidor = (url, init) => {
      if (url.includes('/connect/token')) {
        return String(init?.body).includes('credencial=dispositivo')
          ? new Promise<Response>((r) => { soltar = r })
          : json(200, { access_token: 'tokB', refresh_token: 'rB' })
      }
      return perfil(tokenDe(init).includes('tokB') ? 'beto' : 'ana')
    }
    render(<LoginScreen />, { wrapper })
    const boton = await screen.findByRole('button', { name: 'Entrar con huella' })
    fireEvent.changeText(screen.getByLabelText('Usuario o email'), 'beto')
    fireEvent.changeText(screen.getByLabelText('Contraseña'), 'claveB')
    fireEvent.press(boton)
    await asentar()
    fireEvent(screen.getByLabelText('Contraseña'), 'submitEditing')
    await asentar()
    await act(async () => { soltar(json(200, { access_token: 'tokA', refresh_token: 'rA' })) })
    await asentar()
    expect(canjes()).toBe(1)
    expect(useAuthStore.getState()).toMatchObject({ accessToken: 'tokA', user: { id: 'ana' } })
    expect(mockReplace).toHaveBeenCalledTimes(1)
  })

  it('a sign-in that failed lets the next one through', async () => {
    await savePermission(DE_ANA)
    servidor = (url, init) => {
      if (!url.includes('/connect/token')) return perfil('ana')
      return String(init?.body).includes('credencial=dispositivo') ? json(500, '') : json(200, { access_token: 'a', refresh_token: 'r' })
    }
    render(<LoginScreen />, { wrapper })
    fireEvent.press(await screen.findByRole('button', { name: 'Entrar con huella' }))
    await asentar()
    fireEvent.changeText(screen.getByLabelText('Usuario o email'), 'ana')
    fireEvent.changeText(screen.getByLabelText('Contraseña'), 'claveA')
    fireEvent.press(screen.getByRole('button', { name: 'Ingresar' }))
    await asentar()
    expect(canjes()).toBe(2)
    expect(mockReplace).toHaveBeenCalledTimes(1)
  })
})

describe('a session opened with the fingerprint', () => {
  /** The server as the contract says: revoking p-1 cuts, at the next refresh, the session opened with it. */
  const entrarConP1 = async () => {
    let revocado = false
    let emitidos = 1
    servidor = (url, init) => {
      if (url.includes('/connect/token')) {
        if (!String(init?.body).includes('grant_type=refresh_token')) return json(200, { access_token: 'a1', refresh_token: 'r1' })
        return revocado ? json(400, { error: 'invalid_grant' }) : json(200, { access_token: 'a2', refresh_token: 'r2' })
      }
      if (url.includes('/Sessions/dispositivo')) { emitidos += 1; return json(200, { id: `p-${emitidos}`, permiso: `S${emitidos}`, venceEn: '' }) }
      if (url.includes('/Sessions/p-1')) { revocado = true; return json(200, {}) }
      if (url.includes('/users/me')) return perfil('ana')
      return json(401, {})
    }
    await savePermission(DE_ANA)
    const auth = montarAuth()
    await act(async () => { expect(await auth.current.entrarConPermiso(DE_ANA)).toEqual({ entro: true }) })
    return { revocar: () => { revocado = true } }
  }
  /** Any request: the 401 makes the client refresh, and the refresh decides. */
  const usarLaApp = async () => { await api.get('/api/v1/cosa').catch(() => {}); await asentar() }

  it('its permission is revoked from outside: the forced logout deletes it and the person is asked again', async () => {
    const { revocar } = await entrarConP1()
    revocar()
    await usarLaApp()
    expect(useAuthStore.getState().isAuthenticated).toBe(false)
    expect(mockSecure.has(PERMISO)).toBe(false)
    expect(await getBiometricChoiceFor('ana')).toBeNull()
  })

  it('off and on again: the new permission survives the forced logout of the next refresh', async () => {
    await entrarConP1()
    await apagarHuella('ana')
    expect(await activarHuella({ usuario: 'ana', password: 'x' })).toEqual({ activada: true })
    await usarLaApp()
    expect(useAuthStore.getState().isAuthenticated).toBe(false)
    expect(await getBiometricChoice()).toBe('enabled')
    expect(JSON.parse(mockSecure.get(PERMISO)!)).toMatchObject({ id: 'p-2' })
  })

  it('off: the "no" survives the forced logout it announced', async () => {
    await entrarConP1()
    await apagarHuella('ana')
    await usarLaApp()
    expect(useAuthStore.getState().isAuthenticated).toBe(false)
    expect(await getBiometricChoiceFor('ana')).toBe('disabled')
  })

  it('a token refresh in between does not lose which permission opened the session', async () => {
    const { revocar } = await entrarConP1()
    await usarLaApp()
    expect(useAuthStore.getState()).toMatchObject({ isAuthenticated: true, accessToken: 'a2' })
    revocar()
    await usarLaApp()
    expect(mockSecure.has(PERMISO)).toBe(false)
  })
})

describe('the refresh of a session opened with the fingerprint fails', () => {
  type Respuesta = () => Response
  /** `al entrar`: the client as the sign-in configures it. `al abrir la app`: as the guard does with a saved session. */
  const conSesion = async (donde: 'al entrar' | 'al abrir la app', refresh: Respuesta) => {
    servidor = (url, init) => {
      if (url.includes('/connect/token')) {
        return String(init?.body).includes('grant_type=refresh_token') ? refresh() : json(200, { access_token: 'a1', refresh_token: 'r1' })
      }
      return url.includes('/users/me') ? perfil('ana') : json(401, {})
    }
    await savePermission(DE_ANA)
    if (donde === 'al entrar') {
      const auth = montarAuth()
      await act(async () => { await auth.current.entrarConPermiso(DE_ANA) })
    } else {
      useAuthStore.setState({ isAuthenticated: true, isHydrated: true, accessToken: 'a1', refreshToken: 'r1', permisoDeOrigen: 'p-1' })
      renderHook(() => useAuthGuard(), { wrapper })
      await asentar()
    }
    await api.get('/api/v1/cosa').catch(() => {})
    await asentar()
  }
  const abierta = () => useAuthStore.getState().isAuthenticated

  describe.each(['al entrar', 'al abrir la app'] as const)('%s', (donde) => {
    it('invalid_grant: the session closes and its permission goes', async () => {
      await conSesion(donde, () => json(400, { error: 'invalid_grant' }))
      expect(abierta()).toBe(false)
      expect(mockSecure.has(PERMISO)).toBe(false)
    })

    it.each<[string, Respuesta]>([
      ['400 invalid_request', () => json(400, { error: 'invalid_request' })],
      ['a proxy 403', () => json(403, '<html>Forbidden</html>')],
      ['a proxy 404', () => json(404, '<html>Not found</html>')],
      ['400 with an unreadable body', () => json(400, '{"error":"invalid_gr')],
    ])('%s: the session closes as before, the permission stays', async (_caso, refresh) => {
      await conSesion(donde, refresh)
      expect(abierta()).toBe(false)
      expect(JSON.parse(mockSecure.get(PERMISO)!)).toMatchObject({ id: 'p-1' })
      expect(await getBiometricChoiceFor('ana')).toBe('enabled')
    })

    it.each<[string, Respuesta]>([
      ['408', () => json(408, {})],
      ['429', () => json(429, {})],
      ['500', () => json(500, {})],
      ['503', () => json(503, {})],
      ['no network', sinRed],
    ])('%s: the session stays open and so does the permission', async (_caso, refresh) => {
      await conSesion(donde, refresh)
      expect(abierta()).toBe(true)
      expect(mockSecure.has(PERMISO)).toBe(true)
    })
  })
})

it('opening the app with a half-saved session (no access token) closes it and keeps the fingerprint', async () => {
  await savePermission(DE_ANA)
  useAuthStore.setState({ isAuthenticated: true, isHydrated: true, accessToken: null, refreshToken: 'r1', permisoDeOrigen: 'p-1' })
  renderHook(() => useAuthGuard(), { wrapper })
  await asentar()
  expect(useAuthStore.getState().isAuthenticated).toBe(false)
  expect(mockReplace).toHaveBeenCalledWith('/login')
  expect(mockSecure.has(PERMISO)).toBe(true)
})

describe('a refresh of a closed session answers after someone signed in again', () => {
  const esRefresh = (init?: RequestInit) => String(init?.body).includes('grant_type=refresh_token')
  /** Every sign-in gets the same refresh token on purpose: the closed session is told apart without comparing tokens. */
  const normal = (url: string) => {
    if (url.includes('/connect/token')) return json(200, { access_token: 'a', refresh_token: 'r' })
    return url.includes('/users/me') ? perfil('ana') : json(200, {})
  }
  /** Session 1 (p-1) asked for something, got a 401 and its refresh is still unanswered when the person signs out. */
  const salirConUnRefreshPendiente = async () => {
    await savePermission(DE_ANA)
    servidor = normal
    const auth = montarAuth()
    await act(async () => { expect(await auth.current.entrarConPermiso(DE_ANA)).toEqual({ entro: true }) })
    let responder: (r: Response) => void = () => {}
    servidor = (url, init) => {
      if (esRefresh(init)) return new Promise<Response>((r) => { responder = r })
      return url.includes('/cosa') ? json(401, {}) : normal(url)
    }
    const deLaPrimera = api.get('/api/v1/cosa').then(() => 'ok', (e: { status?: number }) => e.status)
    await asentar()
    await cerrarSesion()
    return { auth, deLaPrimera, responder: async (r: Response) => { await act(async () => { responder(r) }); await asentar() } }
  }

  it.each([
    ['the same permission', DE_ANA, 'huella'],
    ['another permission', { ...DE_ANA, id: 'p-2' }, 'huella'],
    ['the password', { ...DE_ANA, id: 'p-2' }, 'clave'],
  ])('invalid_grant, after signing in with %s: that session and its permission stay', async (_caso, permiso, modo) => {
    const { auth, deLaPrimera, responder } = await salirConUnRefreshPendiente()
    await savePermission(permiso)
    await act(async () => {
      if (modo === 'huella') await auth.current.entrarConPermiso(permiso)
      else await auth.current.login('ana', 'x')
    })
    await responder(json(400, { error: 'invalid_grant' }))
    expect(await deLaPrimera).toBe(401)
    expect(useAuthStore.getState()).toMatchObject({ isAuthenticated: true, accessToken: 'a' })
    expect(JSON.parse(mockSecure.get(PERMISO)!).id).toBe(permiso.id)
  })

  it('success: nothing of the first session is written, and its request fails instead of going out as the second person', async () => {
    const { auth, deLaPrimera, responder } = await salirConUnRefreshPendiente()
    const conTokenDeBeto: string[] = []
    servidor = (url, init) => {
      if (url.includes('/connect/token')) return json(200, { access_token: 'tokB', refresh_token: 'rB' })
      if (url.includes('/cosa') && new Headers(init?.headers).get('Authorization') === 'Bearer tokB') conTokenDeBeto.push(url)
      return url.includes('/users/me') ? perfil('beto') : json(200, {})
    }
    await act(async () => { await auth.current.login('beto', 'x') })
    await responder(json(200, { access_token: 'tokA2', refresh_token: 'rA2' }))
    expect(await deLaPrimera).toBe(401)
    expect(conTokenDeBeto).toEqual([])
    expect(useAuthStore.getState()).toMatchObject({ accessToken: 'tokB', refreshToken: 'rB', user: { id: 'beto' } })
  })

  it('a 401 of the second session does not wait for that refresh: it renews its own, once', async () => {
    const { auth, responder } = await salirConUnRefreshPendiente()
    const renovados: (string | null)[] = []
    let contestar: () => void = () => {}
    servidor = (url, init) => {
      if (esRefresh(init)) {
        renovados.push(new URLSearchParams(String(init?.body)).get('refresh_token'))
        return new Promise<Response>((r) => { contestar = () => r(json(200, { access_token: 'tokB2', refresh_token: 'rB2' })) })
      }
      if (url.includes('/connect/token')) return json(200, { access_token: 'tokB', refresh_token: 'rB' })
      if (url.includes('/users/me')) return perfil('beto')
      return new Headers(init?.headers).get('Authorization') === 'Bearer tokB2' ? json(200, { deQuien: 'beto' }) : json(401, {})
    }
    await act(async () => { await auth.current.login('beto', 'x') })
    const primero = api.get('/api/v1/cosa')
    await asentar()
    // The old answer lands in the middle: a request that comes later still joins the second session's own refresh.
    await responder(json(400, { error: 'invalid_grant' }))
    const segundo = api.get('/api/v1/otra')
    await asentar()
    await act(async () => { contestar() })
    expect(await Promise.all([primero, segundo])).toEqual([{ deQuien: 'beto' }, { deQuien: 'beto' }])
    expect(renovados).toEqual(['rB'])
    expect(useAuthStore.getState()).toMatchObject({ accessToken: 'tokB2', refreshToken: 'rB2', user: { id: 'beto' } })
  })

  it('a request of the first session whose 401 arrives that late fails, without renewing the second one', async () => {
    servidor = normal
    const auth = montarAuth()
    await act(async () => { await auth.current.login('ana', 'x') })
    let responder: (r: Response) => void = () => {}
    servidor = (url) => (url.includes('/cosa') ? new Promise<Response>((r) => { responder = r }) : normal(url))
    const deLaPrimera = api.post('/api/v1/cosa', {}).then(() => 'ok', (e: { status?: number }) => e.status)
    await asentar()
    await cerrarSesion()
    await act(async () => { await auth.current.login('beto', 'x') })
    const antes = pedidos.length
    await act(async () => { responder(json(401, {})) })
    expect(await deLaPrimera).toBe(401)
    expect(pedidos.slice(antes)).toEqual([])
    expect(useAuthStore.getState().isAuthenticated).toBe(true)
  })

  it('within the same session the refresh still renews the tokens and the request goes through', async () => {
    servidor = normal
    const auth = montarAuth()
    await act(async () => { await auth.current.login('ana', 'x') })
    servidor = (url, init) => {
      if (url.includes('/connect/token')) return json(200, { access_token: 'a2', refresh_token: 'r2' })
      return new Headers(init?.headers).get('Authorization') === 'Bearer a2' ? json(200, { listo: true }) : json(401, {})
    }
    expect(await api.get('/api/v1/cosa')).toEqual({ listo: true })
    expect(useAuthStore.getState()).toMatchObject({ accessToken: 'a2', refreshToken: 'r2', user: { id: 'ana' } })
  })
})

it('signing out by hand: a background request rejected with invalid_grant meanwhile does not cost the fingerprint', async () => {
  await savePermission(DE_ANA)
  servidor = (url) => (url.includes('/connect/token') ? json(200, { access_token: 'a', refresh_token: 'r' }) : perfil('ana'))
  const auth = montarAuth()
  await act(async () => { expect(await auth.current.entrarConPermiso(DE_ANA)).toEqual({ entro: true }) })
  let terminarElCierre: () => void = () => {}
  // The server already revoked the sessions, and its answer to the sign-out is still on the way.
  servidor = (url) => {
    if (url.includes('/Sessions/logout')) return new Promise<Response>((r) => { terminarElCierre = () => r(json(200, {})) })
    return url.includes('/connect/token') ? json(400, { error: 'invalid_grant' }) : json(401, {})
  }
  const { result } = renderHook(() => useCerrarSesion(), { wrapper })
  let saliendo: Promise<void> = Promise.resolve()
  act(() => { saliendo = result.current.cerrarSesion() })
  await asentar()
  expect(pedidos).toContain('POST /api/v1/Sessions/logout')
  await api.get('/api/v1/cosa').catch(() => {})
  await asentar()
  await act(async () => { terminarElCierre(); await saliendo })
  expect(useAuthStore.getState().isAuthenticated).toBe(false)
  expect(mockSecure.has(PERMISO)).toBe(true)
  expect(await getBiometricChoiceFor('ana')).toBe(await getBiometricChoice())
  expect(mockReplace).toHaveBeenCalledWith('/login')
})

describe('the profile of a closed session answers after someone else signed in', () => {
  /** Ana's profile is still unanswered when she signs out and Beto signs in. */
  const salirConElPerfilPendiente = async (pedirElPerfil: (auth: ReturnType<typeof montarAuth>) => Promise<unknown>) => {
    const contestar: ((r: Response) => void)[] = []
    const auth = montarAuth()
    servidor = (url) => (url.includes('/connect/token')
      ? json(200, { access_token: 'tokA', refresh_token: 'rA' })
      : new Promise<Response>((r) => { contestar.push(r) }))
    let deAna: Promise<unknown> = Promise.resolve()
    act(() => { deAna = pedirElPerfil(auth) })
    await asentar()
    expect(contestar).toHaveLength(2)
    await cerrarSesion()
    servidor = (url) => (url.includes('/connect/token') ? json(200, { access_token: 'tokB', refresh_token: 'rB' }) : perfil('beto'))
    const deBeto = montarAuth()
    await act(async () => { expect(await deBeto.current.login('beto', 'x')).toBe(true) })
    return { deAna, contestarConEstado: async (status: number) => {
      await act(async () => { contestar.forEach((r) => r(status === 200 ? perfil('ana') : json(status, {}))); await deAna })
      await asentar()
    } }
  }
  const sigueBeto = () => expect(useAuthStore.getState()).toMatchObject({ isAuthenticated: true, accessToken: 'tokB', user: { id: 'beto' } })

  it('a background refresh of the profile writes nothing', async () => {
    useAuthStore.setState({ isAuthenticated: true, accessToken: 'tokA', refreshToken: 'rA', user: { id: 'ana', username: 'ana' } as never })
    const { deAna, contestarConEstado } = await salirConElPerfilPendiente((auth) => auth.current.refreshPermissions())
    await contestarConEstado(200)
    expect(await deAna).toBe(false)
    sigueBeto()
  })

  it.each([200, 500])('a sign-in still loading it (%s) neither writes it nor closes the new session', async (status) => {
    const { deAna, contestarConEstado } = await salirConElPerfilPendiente((auth) => auth.current.login('ana', 'x'))
    await contestarConEstado(status)
    expect(await deAna).toBe(false)
    sigueBeto()
  })
})

describe('what the server answers to the permission', () => {
  const canjear = async (auth = montarAuth()) => {
    let r = null as ResultadoDeHuella | null
    await act(async () => { r = await auth.current.entrarConPermiso(DE_ANA) })
    await asentar()
    return { r, auth }
  }

  it('400 invalid_grant: the permission is spent', async () => {
    servidor = () => json(400, { error: 'invalid_grant' })
    expect((await canjear()).r).toMatchObject({ entro: false, permisoInvalido: true })
  })

  it.each([
    ['200 empty', 200, ''], ['200 html', 200, '<html>'], ['200 without tokens', 200, {}], ['200 with error invalid_grant', 200, { error: 'invalid_grant' }],
    ['429 html', 429, '<html>'], ['429 json', 429, { codigo: 'DemasiadosIntentos' }], ['500', 500, ''], ['502 html', 502, '<html>'], ['503 null', 503, 'null'],
    ['400 temporarily_unavailable', 400, { error: 'temporarily_unavailable' }], ['400 invalid_request', 400, { error: 'invalid_request' }],
    ['400 invalid_client', 400, { error: 'invalid_client' }], ['401 empty', 401, ''], ['404', 404, ''], ['400 unknown', 400, { error: 'INVALID' }],
  ])('%s: the permission is still good, says why and counts no password attempt', async (_caso, status, cuerpo) => {
    servidor = () => json(status, cuerpo)
    const { r, auth } = await canjear()
    expect(r).toMatchObject({ entro: false, permisoInvalido: false, mensaje: expect.stringMatching(/\S/) })
    expect(auth.current.failedAttempts).toBe(0)
    expect(useAuthStore.getState().isAuthenticated).toBe(false)
  })

  it.each([
    ['the network', new TypeError('Network request failed')],
    ['an abort', Object.assign(new Error('Aborted'), { name: 'AbortError' })],
    ['anything else', new Error('x')],
  ])('a failure of %s: the permission is still good', async (_caso, falla) => {
    servidor = () => { throw falla }
    expect((await canjear()).r).toMatchObject({ entro: false, permisoInvalido: false })
  })

  it.each([500, 401])('the profile answers %s after the exchange: no session, and the permission stays', async (status) => {
    await savePermission(DE_ANA)
    servidor = (url) => (url.includes('/connect/token') ? json(200, { access_token: 'a', refresh_token: 'r' }) : json(status, ''))
    expect((await canjear()).r).toMatchObject({ entro: false, permisoInvalido: false })
    expect(useAuthStore.getState().isAuthenticated).toBe(false)
    expect(mockSecure.has(PERMISO)).toBe(true)
  })
})

it('a password sign-in that loses the network at the profile keeps that person\'s permission and leaves no session', async () => {
  await savePermission(DE_ANA)
  const desconectar = conectarCierreDeSesion(new QueryClient(), { removeClient: async () => {} })
  servidor = (url) => (url.includes('/connect/token') ? json(200, { access_token: 'a', refresh_token: 'r' }) : sinRed())
  const auth = montarAuth()
  await act(async () => { expect(await auth.current.login('ana', 'x')).toBe(false) })
  await asentar()
  desconectar()
  expect(useAuthStore.getState()).toMatchObject({ isAuthenticated: false, accessToken: null })
  expect(await getBiometricChoice()).toBe('enabled')
  expect(mockSecure.has(PERMISO)).toBe(true)
})

describe('a permission the server could not revoke', () => {
  const conRed = (url: string) => {
    if (url.includes('/connect/token')) return json(200, { access_token: 'a', refresh_token: 'r' })
    return url.includes('/users/me') ? perfil('ana') : json(200, {})
  }
  const apagarSinRed = async () => {
    await savePermission(DE_ANA)
    useAuthStore.setState({ isAuthenticated: true, accessToken: 'a', refreshToken: 'r', user: { id: 'ana', username: 'ana' } as never })
    servidor = sinRed
    expect(await apagarHuella('ana')).toBe('pendiente')
    await cerrarSesion()
    pedidos = []
    servidor = conRed
  }

  it('is revoked when that person signs in again, once', async () => {
    await apagarSinRed()
    const auth = montarAuth()
    await act(async () => { expect(await auth.current.login('ana', 'x')).toBe(true) })
    await waitFor(() => expect(anulaciones()).toEqual(['DELETE /api/v1/Sessions/p-1']))
    await asentar()
    await act(async () => { await auth.current.login('ana', 'x') })
    await asentar()
    expect(anulaciones()).toHaveLength(1)
  })

  it('is not asked under another person\'s session, and waits for its owner', async () => {
    await apagarSinRed()
    servidor = (url) => (url.includes('/users/me') ? perfil('beto') : conRed(url))
    const auth = montarAuth()
    await act(async () => { await auth.current.login('beto', 'x') })
    await asentar()
    expect(anulaciones()).toEqual([])
    servidor = conRed
    await act(async () => { await auth.current.login('ana', 'x') })
    await waitFor(() => expect(anulaciones()).toEqual(['DELETE /api/v1/Sessions/p-1']))
  })
})

it('signs in with the email after activating it in Mi cuenta with the username: same person, it stays on', async () => {
  await savePermission(DE_ANA)
  servidor = (url) => (url.includes('/connect/token') ? json(200, { access_token: 'a', refresh_token: 'r' }) : perfil('ana'))
  render(<LoginScreen />, { wrapper })
  fireEvent.changeText(screen.getByLabelText('Usuario o email'), 'ana@forward.test')
  fireEvent.changeText(screen.getByLabelText('Contraseña'), 'claveA')
  fireEvent.press(screen.getByRole('button', { name: 'Ingresar' }))
  await waitFor(() => expect(mockReplace).toHaveBeenCalled())
  expect(useOfertaDeHuella.getState().pendiente).toBeNull()
  expect(await getBiometricChoice()).toBe('enabled')
})

it('a server without the permission (404): the person said yes once, and the next sign-in does not ask again', async () => {
  servidor = (url) => {
    if (url.includes('/connect/token')) return json(200, { access_token: 'a', refresh_token: 'r' })
    return url.includes('/users/me') ? perfil('ana') : json(404, '')
  }
  const ingresar = async () => {
    const vista = render(<LoginScreen />, { wrapper })
    fireEvent.changeText(screen.getByLabelText('Usuario o email'), 'ana')
    fireEvent.changeText(screen.getByLabelText('Contraseña'), 'claveA')
    fireEvent.press(screen.getByRole('button', { name: 'Ingresar' }))
    await waitFor(() => expect(mockReplace).toHaveBeenCalled())
    mockReplace.mockClear()
    vista.unmount()
  }
  await ingresar()
  expect(useOfertaDeHuella.getState().pendiente).not.toBeNull()
  expect(await activarHuella({ usuario: 'ana', password: 'claveA' })).toEqual({ activada: false, motivo: 'Entrar con huella todavía no está disponible.' })
  await cerrarSesion()
  await ingresar()
  expect(useOfertaDeHuella.getState().pendiente).toBeNull()
  // It is not the person's "no": nothing was decided.
  expect(await getBiometricChoice()).toBeNull()
})
