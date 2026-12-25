/**
 * The fingerprint's permission and the password never leave their place: the permission only lives in its protected
 * key and the password nowhere. Real HTTP client, hook, stores, query cache and persister; only the phone and the
 * server are doubles.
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

import { act, renderHook } from '@testing-library/react-native'
import AsyncStorage from '@react-native-async-storage/async-storage'
import * as Sentry from '@sentry/react-native'
import { QueryClientProvider } from '@tanstack/react-query'
import { persistQueryClientSubscribe } from '@tanstack/react-query-persist-client'
import React from 'react'
import { crearQueryClient, opcionesDePersistencia } from '@/core/query/queryClient'
import { mmkvPersister } from '@/core/query/persistConfig'
import { storage } from '@/core/utils/storage'
import { useAuth } from '../hooks/useAuth'
import { activarHuella, apagarHuella } from '../lib/permisoDeHuella'
import { useAuthStore } from '../store/auth.store'
import { deleteStoredPassword, readPermission } from '../utils/biometrics'

const CLAVE = 'claveSecretaDeAna'
const CLAVE_VIEJA = 'claveDeUnaVersionVieja'
const PERMISO = 'permisoSecretoDelTelefono'
const SECRETOS = new RegExp([CLAVE, CLAVE_VIEJA, PERMISO].join('|'))

/** Text of anything that was logged or reported, errors included (their message and own fields). */
const texto = (valor: unknown): string =>
  valor instanceof Error ? `${valor.name} ${valor.message} ${JSON.stringify({ ...valor })}` : typeof valor === 'object' ? JSON.stringify(valor) : String(valor)

const respuesta = (status: number, cuerpo: unknown) =>
  new Response(JSON.stringify(cuerpo), { status, headers: { 'Content-Type': 'application/json' } })

/** What the server answers to each route; a test replaces the one it needs. */
let servidor: Record<string, () => Response>
const consola: jest.SpyInstance[] = []

beforeEach(() => {
  jest.clearAllMocks()
  // The storage key lives there too: only the fingerprint's keys are cleared.
  for (const k of [...mockSecure.keys()]) if (k.startsWith('forward_biometric')) mockSecure.delete(k)
  for (const metodo of ['log', 'info', 'warn', 'error', 'debug'] as const) consola.push(jest.spyOn(console, metodo).mockImplementation(() => {}))
  servidor = {
    '/connect/token': () => respuesta(200, { access_token: 'a1', refresh_token: 'r1' }),
    '/Sessions/dispositivo': () => respuesta(200, { id: 'p-1', permiso: PERMISO, venceEn: '2027-03-10T00:00:00Z' }),
    '/Sessions/p-1': () => respuesta(500, { title: 'falla' }),
  }
  global.fetch = jest.fn(async (url: string) => {
    const ruta = Object.keys(servidor).find((r) => String(url).includes(r))
    return ruta ? servidor[ruta]() : respuesta(200, { id: 'u1', username: 'ana.g', modulosPermitidos: [], capacidades: [], roles: [] })
  }) as never
})
afterEach(() => { consola.splice(0).forEach((espia) => espia.mockRestore()) })

async function montar() {
  const qc = crearQueryClient()
  const dejarDeGuardar = persistQueryClientSubscribe({ queryClient: qc, persister: mmkvPersister, dehydrateOptions: opcionesDePersistencia })
  const { result, unmount } = renderHook(() => useAuth(), {
    wrapper: ({ children }: { children: React.ReactNode }) => <QueryClientProvider client={qc}>{children}</QueryClientProvider>,
  })
  const cerrar = () => { unmount(); dejarDeGuardar(); qc.clear() }
  return { qc, auth: () => result.current, cerrar }
}

/** Every place the app writes to, except the protected key. */
async function todoLoEscrito(qc: ReturnType<typeof crearQueryClient>) {
  const claves = await AsyncStorage.getAllKeys()
  const reportes = [Sentry.captureException, Sentry.captureMessage, Sentry.addBreadcrumb, Sentry.setContext, Sentry.setTag, Sentry.setUser]
  return {
    consola: consola.flatMap((espia) => espia.mock.calls.flat().map(texto)).join('\n'),
    sentry: reportes.flatMap((f) => (f as jest.Mock).mock.calls.flat().map(texto)).join('\n'),
    cache: JSON.stringify([qc.getQueryCache().getAll().map((q) => [q.queryKey, q.state]), qc.getMutationCache().getAll().map((m) => m.state)]),
    asyncStorage: JSON.stringify(await AsyncStorage.multiGet(claves)),
    mmkv: storage.getAllKeys().map((k) => storage.getString(k)).join('\n'),
    sesion: JSON.stringify(useAuthStore.getState()),
    urls: (global.fetch as jest.Mock).mock.calls.map(([url]) => String(url)).join('\n'),
    secureStore: JSON.stringify([...mockSecure].filter(([k]) => k !== 'forward_biometric_permiso')),
  }
}
const sinSecretos = async (qc: ReturnType<typeof crearQueryClient>) => {
  for (const [lugar, escrito] of Object.entries(await todoLoEscrito(qc))) expect({ lugar, filtra: SECRETOS.test(escrito) }).toEqual({ lugar, filtra: false })
}

it('password login, activation, entering with the fingerprint and turning it off leave no secret behind', async () => {
  const { qc, auth, cerrar } = await montar()
  await act(async () => { expect(await auth().login('ana.g', CLAVE)).toBe(true) })
  expect(await activarHuella({ usuario: 'ana.g', password: CLAVE })).toEqual({ activada: true })
  const leido = await readPermission()
  if (leido.status !== 'read') throw new Error('the permission was not saved')
  expect(leido.permission.permiso).toBe(PERMISO)
  await act(async () => { expect(await auth().entrarConPermiso(leido.permission)).toEqual({ entro: true }) })
  await sinSecretos(qc)
  // The permission is where it has to be, and the password is not even there.
  expect(mockSecure.get('forward_biometric_permiso')).not.toContain(CLAVE)
  await apagarHuella('ana.g')
  await act(async () => {})
  await sinSecretos(qc)
  expect(JSON.stringify([...mockSecure])).not.toMatch(SECRETOS)
  cerrar()
})

it('the failures that get logged or reported do not carry them either', async () => {
  const { qc, auth, cerrar } = await montar()
  await act(async () => { await auth().login('ana.g', CLAVE) })
  servidor['/Sessions/dispositivo'] = () => respuesta(500, { title: 'falla' })
  servidor['/connect/token'] = () => respuesta(503, { title: 'falla' })
  expect((await activarHuella({ usuario: 'ana.g', password: CLAVE })).activada).toBe(false)
  await act(async () => { await auth().entrarConPermiso({ id: 'p-1', usuario: 'ana.g', permiso: PERMISO }) })
  await sinSecretos(qc)
  // Control: the failure was really written somewhere, so the check above looked at something.
  expect((await todoLoEscrito(qc)).consola).toContain('/Sessions/dispositivo')
  cerrar()
})

it('updating from a build that stored the password deletes it without sending it', async () => {
  const { qc, cerrar } = await montar()
  mockSecure.set('forward_biometric_credentials', JSON.stringify({ username: 'ana.g', password: CLAVE_VIEJA }))
  mockSecure.set('forward_biometric_saved', 'true')
  await deleteStoredPassword()
  expect(global.fetch).not.toHaveBeenCalled()
  expect(JSON.stringify([...mockSecure])).not.toMatch(SECRETOS)
  await sinSecretos(qc)
  cerrar()
})
