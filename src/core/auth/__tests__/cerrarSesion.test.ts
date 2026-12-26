/**
 * Audit tranche 1, S1 (A-01 + M-02): one `cerrarSesion()` for every logout path. After it, nothing of the
 * previous session stays on the phone: tokens, the react-query cache (memory and disk, mutations included),
 * the active trip of the driver console (`forward-logistica-store`). A forced logout (the server said `invalid_grant`)
 * deletes only the fingerprint permission that session was opened with; a manual one keeps it, so "Entrar con huella"
 * still works (S2, SEG-R3-01, owner's decision: "cada uno tiene su teléfono").
 */
// The store lives inside the factory: `core/utils/storage.ts` reads SecureStore while the imports load.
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

import '@/core/api/__testing__/xhrPorFetch'
import AsyncStorage from '@react-native-async-storage/async-storage'
import { persistQueryClientSubscribe } from '@tanstack/react-query-persist-client'
import { api, configureApiClient } from '@/core/api/client'
import { crearQueryClient, opcionesDePersistencia } from '@/core/query/queryClient'
import { mmkvPersister } from '@/core/query/persistConfig'
import { useFiltrosStore } from '@/core/hooks/useFiltroPersistente'
import { storage } from '@/core/utils/storage'
import { useLogisticaStore } from '@/features/logistica/store/logistica.store'
import { useHojaRutaGuardada } from '@/features/logistica/store/hojaRutaGuardada.store'
import { useAuthStore } from '../store/auth.store'
import { useOfertaDeHuella } from '../store/ofertaDeHuella.store'
import { alRechazarElRefresh, cerrarSesion, conectarCierreDeSesion } from '../lib/cerrarSesion'

const PERMISO_HUELLA = 'forward_biometric_permiso'
const ID_HUELLA = 'forward_biometric_permiso_id'
const DUENIO_HUELLA = 'forward_biometric_user'
const VIAJE = { id: 'hoja-1', detalles: [{ id: 'p1', clienteNombre: 'Almacén Don Pepe', direccion: 'Mitre 123' }] }

const mockFetch = jest.fn()
const responder = (status: number, body: unknown) =>
  mockFetch.mockResolvedValueOnce({ ok: status >= 200 && status < 300, status, json: () => Promise.resolve(body) })

/**
 * Open session with data in every store: the Inicio summary in the cache (saved on the phone by the same
 * subscription PersistQueryClientProvider uses, with the app persister), a pending mutation, an active trip
 * and a saved fingerprint credential. The logout wiring is connected as `app/_layout.tsx` does.
 */
async function conSesion(permisoDeOrigen: string | null = null) {
  const qc = crearQueryClient()
  const dejarDeGuardar = persistQueryClientSubscribe({ queryClient: qc, persister: mmkvPersister, dehydrateOptions: opcionesDePersistencia })
  const desconectar = conectarCierreDeSesion(qc, mmkvPersister)
  useAuthStore.setState({ isAuthenticated: true, accessToken: 't1', refreshToken: 'r1', permisoDeOrigen })
  qc.setQueryData(['inicio', 'resumen'], { ventas: null, compras: null, autorizacionesPendientes: { cantidad: 2, importes: [] } })
  qc.getMutationCache().build(qc, { mutationKey: ['cobro'] })
  useHojaRutaGuardada.getState().guardar(VIAJE as never)
  useLogisticaStore.getState().setActiveTripId((VIAJE as { id: string }).id)
  mockSecure.set(PERMISO_HUELLA, JSON.stringify({ id: 'p-1', permiso: 'S', usuario: 'chofer', venceEn: '' }))
  mockSecure.set(ID_HUELLA, 'p-1')
  mockSecure.set(DUENIO_HUELLA, 'chofer')
  useOfertaDeHuella.getState().ofrecer({ username: 'chofer', password: 'secreta' })
  useFiltrosStore.getState().poner('socios.lista', { busqueda: 'pepe' })
  expect((await mmkvPersister.restoreClient())?.clientState.queries).toHaveLength(1)
  // SEG-10: the trip lives in the encrypted store.
  expect(storage.getString('forward-hoja-ruta-guardada')).toContain('Almacén Don Pepe')
  return { qc, soltar: () => { dejarDeGuardar(); desconectar() } }
}

/** Every store of the previous session is empty; the fingerprint permission depends on the kind and on what opened it. */
async function sinNadaDeLaSesion(qc: ReturnType<typeof crearQueryClient>, huella: 'borrada' | 'conservada') {
  const auth = useAuthStore.getState()
  expect({ isAuthenticated: auth.isAuthenticated, accessToken: auth.accessToken, refreshToken: auth.refreshToken, user: auth.user })
    .toEqual({ isAuthenticated: false, accessToken: null, refreshToken: null, user: null })
  expect(qc.getQueryCache().getAll()).toHaveLength(0)
  expect(qc.getMutationCache().getAll()).toHaveLength(0)
  // The disk holds nothing (not an empty client) even if the app dies right away.
  expect(await mmkvPersister.restoreClient()).toBeUndefined()
  expect(useLogisticaStore.getState().activeTripId).toBeNull()
  expect(useHojaRutaGuardada.getState().hoja).toBeNull()
  expect(storage.getString('forward-hoja-ruta-guardada')).toBeUndefined()
  expect(storage.getString('forward-logistica-store')).toBeUndefined()
  expect(await AsyncStorage.getItem('forward-logistica-store')).toBeNull()
  // The saved list filters of the previous person are not inherited by the next one.
  expect(useFiltrosStore.getState().valores).toEqual({})
  // An unanswered offer holds a password in memory: it goes in both kinds.
  expect(useOfertaDeHuella.getState().pendiente).toBeNull()
  const conservada = huella === 'conservada'
  expect(mockSecure.has(PERMISO_HUELLA)).toBe(conservada)
  expect(mockSecure.has(ID_HUELLA)).toBe(conservada)
  expect(useAuthStore.getState().permisoDeOrigen).toBeNull()
}

beforeEach(async () => {
  mockFetch.mockReset()
  global.fetch = mockFetch as unknown as typeof fetch
  mockSecure.clear()
  await AsyncStorage.clear()
})

describe('cerrarSesion(): the next user of the phone sees nothing of the previous one', () => {
  it('manual logout empties tokens, query cache and active trip, but keeps the fingerprint credential and decision', async () => {
    const { qc, soltar } = await conSesion()
    await cerrarSesion()
    await sinNadaDeLaSesion(qc, 'conservada')
    soltar()
  })

  it.each([
    ['the fingerprint: its permission goes', 'p-1', 'borrada'],
    ['the password: the permission activated later stays', null, 'conservada'],
    ['a fingerprint permission that is no longer the saved one: the new one stays', 'p-0', 'conservada'],
  ] as const)('forced logout (refresh rejected with invalid_grant) of a session opened with %s', async (_caso, origen, huella) => {
    const { qc, soltar } = await conSesion(origen)
    configureApiClient({
      getToken: () => useAuthStore.getState().accessToken,
      getRefreshToken: () => useAuthStore.getState().refreshToken,
      onTokensRefreshed: (t) => useAuthStore.getState().setTokens(t),
      onUnauthorized: alRechazarElRefresh,
    })
    responder(401, {})
    responder(400, { error: 'invalid_grant' })

    await expect(api.get('/api/v1/Inicio/resumen')).rejects.toMatchObject({ status: 401 })
    await new Promise((r) => setTimeout(r, 0))
    await sinNadaDeLaSesion(qc, huella)
    soltar()
  })

  it('a path that only drops the tokens empties everything too; with no answer from the server, the fingerprint stays', async () => {
    const { qc, soltar } = await conSesion('p-1')
    useAuthStore.getState().logout()
    await new Promise((r) => setTimeout(r, 0))
    await sinNadaDeLaSesion(qc, 'conservada')
    soltar()
  })

  it('what opened the session survives restarting the app', async () => {
    const { soltar } = await conSesion('p-1')
    expect(JSON.parse(storage.getString('forward-auth-secure-v2')!).state.permisoDeOrigen).toBe('p-1')
    soltar()
  })

  it('authenticating again (or rehydrating the session on app start) clears nothing', async () => {
    const { qc, soltar } = await conSesion()
    useAuthStore.setState({ isAuthenticated: true, accessToken: 't2' })
    expect(qc.getQueryData(['inicio', 'resumen'])).toBeTruthy()
    expect(await mmkvPersister.restoreClient()).toBeTruthy()
    expect(useHojaRutaGuardada.getState().hoja).not.toBeNull()
    expect(mockSecure.has(PERMISO_HUELLA)).toBe(true)
    soltar()
  })

  it.each([['manual', {}], ['forced', { forzado: true }]])(
    '%s logout keeps the offline queues (sales and driver console) for when the signal comes back',
    async (_tipo, opciones) => {
      const { soltar } = await conSesion()
      const colas = {
        'ventas-sin-senal:u1': '[{"id":"venta-1"}]',
        'ventas-sin-senal:u1:rotas': '[{"id":"venta-0"}]',
        'consola-sin-senal:u1': '[{"id":"entrega-1"}]',
      }
      Object.entries(colas).forEach(([clave, valor]) => storage.set(clave, valor))
      await cerrarSesion(opciones)
      Object.entries(colas).forEach(([clave, valor]) => expect(storage.getString(clave)).toBe(valor))
      soltar()
    },
  )
})

// S9: a step that fails must not leave the person's data on the phone for the steps after it.
describe.each([
  ['emptying the saved cache', () => jest.spyOn(mmkvPersister, 'removeClient')],
  ['the first registered cleanup', () => jest.spyOn(useLogisticaStore.persist, 'clearStorage')],
])('when %s fails', (_, espiar) => {
  it('every later step still runs and the logout still rejects', async () => {
    const { qc, soltar } = await conSesion('p-1')
    const falla = espiar().mockImplementationOnce(() => Promise.reject(new Error('disco')))
    await expect(cerrarSesion({ forzado: true })).rejects.toThrow('disco')

    expect(useLogisticaStore.getState().activeTripId).toBeNull()
    expect(useHojaRutaGuardada.getState().hoja).toBeNull()
    expect(storage.getString('forward-hoja-ruta-guardada')).toBeUndefined()
    expect(useFiltrosStore.getState().valores).toEqual({})
    expect(useOfertaDeHuella.getState().pendiente).toBeNull()
    expect(mockSecure.has(PERMISO_HUELLA)).toBe(false)
    expect(qc.getQueryCache().getAll()).toHaveLength(0)
    falla.mockRestore()
    soltar()
  })
})

describe('when clearing the query cache fails', () => {
  it('the saved cache is still deleted and the logout rejects', async () => {
    const { qc, soltar } = await conSesion()
    const limpiar = jest.spyOn(qc, 'clear').mockImplementation(() => { throw new Error('memoria') })

    await expect(cerrarSesion()).rejects.toThrow('memoria')

    expect(await mmkvPersister.restoreClient()).toBeUndefined()
    limpiar.mockRestore()
    soltar()
  })
})
