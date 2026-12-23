import { act, renderHook } from '@testing-library/react-native'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import React from 'react'
import { useAuthGuard } from '../../../../hooks/useAuthGuard'
import {
  dejarCorrer, instalarRed, pedidosPorXhr, type PedidoFalso, type RespuestaFalsa,
} from '@/core/api/__testing__/pantallaApagada'
import { api, attemptRefresh, clienteConfigurado, configureApiClient } from '@/core/api/client'
import { storage } from '@/core/utils/storage'
import { useAuth } from '../hooks/useAuth'
import { configurarClienteDeLaSesion, prepararClienteSinPantallas } from '../lib/clienteDeLaSesion'
import { useAuthStore } from '../store/auth.store'

jest.mock('expo-router', () => ({
  useRouter: () => ({ replace: jest.fn() }),
  useSegments: () => ['(tabs)'],
  useRootNavigationState: () => ({ key: 'raiz' }),
}))
jest.mock('@/core/utils/logger', () => ({ logger: { warn: jest.fn(), info: jest.fn(), error: jest.fn() } }))

/*
 * Who configures the API client, and what a rejected renewal does in each case. The client and the store are the real ones;
 * the location task itself is in `logistica/gps/__tests__/arranqueSinPantallas.test.ts`.
 */
const PERFIL = { id: 'u1', username: 'ana', email: 'ana@forward.test', permissions: [], roles: [] }
let alRenovar: RespuestaFalsa
let vigente: string
const servidor = ({ url, encabezados }: PedidoFalso): RespuestaFalsa => {
  if (url.endsWith('/connect/token')) return alRenovar
  // The profile load does not renew the token: only the requests of `api` find out that it expired.
  if (url.includes('/users/me')) return { status: 200, cuerpo: PERFIL }
  return encabezados.authorization === `Bearer ${vigente}` ? { status: 200, cuerpo: PERFIL } : { status: 401, cuerpo: {} }
}
const refrescos = () => pedidosPorXhr.filter((p) => p.url.endsWith('/connect/token')).map((p) => new URLSearchParams(p.cuerpo as string).get('refresh_token'))
const enDisco = () => (JSON.parse(storage.getString('forward-auth-secure-v2') ?? 'null') as { state: Record<string, unknown> } | null)?.state
const wrapper = ({ children }: { children: React.ReactNode }) => <QueryClientProvider client={new QueryClient()}>{children}</QueryClientProvider>
const asentar = () => act(async () => { await dejarCorrer(); await new Promise((r) => setTimeout(r, 20)); await dejarCorrer() })
const RECHAZO = { status: 400, cuerpo: { error: 'invalid_grant' } }
const RENOVADO = { status: 200, cuerpo: { access_token: 'a2', refresh_token: 'r2' } }

/** A renewal the server has not answered yet: `contestar` delivers the answer. */
const renovacionEnVuelo = ({ status, cuerpo }: { status: number; cuerpo: unknown }) => {
  let contestar = () => {}
  const Original = global.XMLHttpRequest
  global.XMLHttpRequest = class {
    onload?: () => void
    status = status
    responseText = JSON.stringify(cuerpo)
    open() {}
    setRequestHeader() {}
    getAllResponseHeaders() { return '' }
    send() { contestar = () => this.onload?.() }
  } as never
  const renovacion = attemptRefresh()
  global.XMLHttpRequest = Original
  return { renovacion, contestar: () => contestar() }
}
const OTRA_PERSONA = { user: { ...PERFIL, id: 'u2', username: 'beto' } as never, accessToken: 'b1', refreshToken: 's1', isAuthenticated: true }

/** The client as a new process leaves it: connected to nobody. */
const procesoNuevo = () => configureApiClient({ getToken: () => null, getRefreshToken: () => null, onTokensRefreshed: null as never, onUnauthorized: null as never })

beforeEach(() => {
  vigente = 'a1'
  alRenovar = RENOVADO
  instalarRed(servidor)
  procesoNuevo()
  useAuthStore.setState({ user: PERFIL as never, accessToken: 'a1', refreshToken: 'r1', isAuthenticated: true, isHydrated: true, permisoDeOrigen: null })
})

describe('S3.3: the app opens after a renewal rejected without screens', () => {
  it('without screens nothing closes and that token is not sent again; useAuthGuard tries it and logs out, as today', async () => {
    vigente = 'otro'
    alRenovar = RECHAZO
    await prepararClienteSinPantallas()
    await expect(api.get('/api/v1/cosa', { sinReloj: true })).rejects.toMatchObject({ status: 401 })
    await expect(api.get('/api/v1/cosa', { sinReloj: true })).rejects.toMatchObject({ status: 401 })
    expect(refrescos()).toEqual(['r1'])
    expect(useAuthStore.getState()).toMatchObject({ isAuthenticated: true, refreshToken: 'r1' })

    renderHook(() => useAuthGuard(), { wrapper })
    await asentar()
    await act(async () => { await expect(api.get('/api/v1/cosa', { sinReloj: true })).rejects.toMatchObject({ status: 401 }) })
    await asentar()
    expect(refrescos()).toEqual(['r1', 'r1'])
    expect(useAuthStore.getState()).toMatchObject({ isAuthenticated: false, accessToken: null, refreshToken: null, user: null })
  })

  it('a renewal in flight without screens that is rejected with the app already open logs out', async () => {
    // `r1` was already rejected in this process by the test above.
    useAuthStore.setState({ refreshToken: 'r5' })
    await prepararClienteSinPantallas()
    const { renovacion, contestar } = renovacionEnVuelo(RECHAZO)
    renderHook(() => useAuthGuard(), { wrapper })
    contestar()
    await act(async () => { expect(await renovacion).toBe(false) })
    await asentar()
    expect(useAuthStore.getState().isAuthenticated).toBe(false)
  })

  it.each([['accepted', RENOVADO], ['rejected', RECHAZO]])(
    'a renewal in flight without screens that is %s after a logout and the login of another person leaves the new session alone', async (_, respuesta) => {
      useAuthStore.setState({ refreshToken: 'r6' })
      await prepararClienteSinPantallas()
      const { renovacion, contestar } = renovacionEnVuelo(respuesta)
      const alRechazar = jest.fn()
      useAuthStore.getState().logout()
      configurarClienteDeLaSesion(alRechazar)
      useAuthStore.setState(OTRA_PERSONA)
      contestar()
      expect(await renovacion).toBe(false)
      expect(alRechazar).not.toHaveBeenCalled()
      expect(useAuthStore.getState()).toMatchObject({ user: { id: 'u2' }, accessToken: 'b1', refreshToken: 's1', isAuthenticated: true })
      expect(enDisco()).toMatchObject({ user: { id: 'u2' }, accessToken: 'b1', refreshToken: 's1' })

      expect(await attemptRefresh()).toBe(true)
      expect(refrescos()).toEqual(['s1'])
      expect(enDisco()).toMatchObject({ user: { id: 'u2' }, accessToken: 'a2', refreshToken: 'r2' })
    })
})

describe('S3.1: the app start and the sign-in behave as before', () => {
  it('useAuthGuard: an expired token is renewed and the session stays open', async () => {
    vigente = 'a2'
    renderHook(() => useAuthGuard(), { wrapper })
    await asentar()
    await act(async () => { await api.get('/api/v1/cosa', { sinReloj: true }) })
    expect(useAuthStore.getState()).toMatchObject({ isAuthenticated: true, accessToken: 'a2', refreshToken: 'r2' })
    expect(enDisco()).toMatchObject({ accessToken: 'a2', refreshToken: 'r2' })
  })

  it('login after a start without screens: the client is the app\'s, and a rejection logs out', async () => {
    await prepararClienteSinPantallas()
    useAuthStore.setState({ user: null, accessToken: null, refreshToken: null, isAuthenticated: false })
    alRenovar = { status: 200, cuerpo: { access_token: 'a1', refresh_token: 'r9' } }
    const { result } = renderHook(() => useAuth(), { wrapper })
    await act(async () => { expect(await result.current.login('ana', 'x')).toBe(true) })
    expect(useAuthStore.getState()).toMatchObject({ isAuthenticated: true, accessToken: 'a1', refreshToken: 'r9' })

    vigente = 'otro'
    alRenovar = RECHAZO
    await act(async () => { await expect(api.get('/api/v1/cosa', { sinReloj: true })).rejects.toMatchObject({ status: 401 }) })
    await asentar()
    expect(refrescos()).toEqual(['r9'])
    expect(useAuthStore.getState().isAuthenticated).toBe(false)
  })

  it('a client the app already configured is left alone', async () => {
    const alRechazar = jest.fn()
    configurarClienteDeLaSesion(alRechazar)
    expect(clienteConfigurado()).toBe(true)
    await prepararClienteSinPantallas()
    alRenovar = RECHAZO
    expect(await attemptRefresh()).toBe(false)
    expect(alRechazar).toHaveBeenCalledWith({ invalidGrant: true })
  })
})

it('the renewed pair reaches the disk even if a listener of the session throws, exactly as the store writes it', async () => {
  useAuthStore.getState().setTokens({ accessToken: 'a2', refreshToken: 'r2' })
  const comoLaTienda = storage.getString('forward-auth-secure-v2')
  useAuthStore.setState({ accessToken: 'a1', refreshToken: 'r1' })
  configurarClienteDeLaSesion(jest.fn())
  const soltar = useAuthStore.subscribe(() => { throw new Error('oyente roto') })
  try {
    expect(await attemptRefresh()).toBe(true)
  } finally {
    soltar()
  }
  expect(enDisco()).toMatchObject({ accessToken: 'a2', refreshToken: 'r2', isAuthenticated: true, user: { id: 'u1' } })
  expect(storage.getString('forward-auth-secure-v2')).toBe(comoLaTienda)
})

it.each([
  ['logs out', () => useAuthStore.getState().logout(), { accessToken: null, refreshToken: null, isAuthenticated: false }],
  ['opens another session', () => useAuthStore.setState(OTRA_PERSONA), { accessToken: 'b1', refreshToken: 's1', isAuthenticated: true }],
])('if a listener %s during the renewal and a later one throws, that stays on disk and not the renewed pair', async (_, accion, queda) => {
  configurarClienteDeLaSesion(jest.fn())
  let hecho = false
  const soltar = [
    useAuthStore.subscribe(() => {
      if (hecho) return
      hecho = true
      accion()
    }),
    useAuthStore.subscribe(() => { throw new Error('oyente roto') }),
  ]
  try {
    await attemptRefresh()
  } finally {
    soltar.forEach((s) => s())
  }
  expect(hecho).toBe(true)
  expect(useAuthStore.getState()).toMatchObject(queda)
  expect(enDisco()).toMatchObject(queda)
})
