/**
 * F7: core does not know the stores of the driver console, they register their own cleanup. If nobody loaded them, the
 * next person would inherit the previous one's trip. So this goes through the real entry (`index.js`, and then the root
 * layout, the first screen module expo-router renders whatever the route) and never imports a store of the console:
 * importing one here would register it and hide the fault.
 */
const mockDisco = new Map<string, Map<string, string>>()
jest.mock('react-native-mmkv', () => ({
  existsMMKV: () => true,
  createMMKV: ({ id }: { id: string }) => {
    if (!mockDisco.has(id)) mockDisco.set(id, new Map())
    const archivo = mockDisco.get(id)!
    return {
      set: (k: string, v: string) => { archivo.set(k, v) },
      getString: (k: string) => archivo.get(k),
      remove: (k: string) => archivo.delete(k),
      clearAll: () => archivo.clear(),
      getAllKeys: () => [...archivo.keys()],
    }
  },
}))
jest.mock('expo-secure-store', () => ({
  getItem: () => 'clave-de-prueba',
  setItem: jest.fn(),
  getItemAsync: jest.fn(async () => null),
  setItemAsync: jest.fn(async () => {}),
  deleteItemAsync: jest.fn(async () => {}),
}))
jest.mock('expo-task-manager', () => ({ defineTask: jest.fn() }))
jest.mock('expo-local-authentication', () => ({}))
jest.mock('../global.css', () => ({}))
// The router itself needs Metro (`require.context`). What it does first is load the root layout.
jest.mock('expo-router/entry', () => { require('../app/_layout') })

// Importing the whole root layout is slow the first time.
jest.setTimeout(60_000)

const TRIP = 'forward-logistica-store'
const HOJA = 'forward-hoja-ruta-guardada'
const COLA = 'consola-sin-senal:u1'

const disco = () => mockDisco.get('forward-app-storage')!

/** A cold start on a phone where a driver left a trip open: only what is on disk, no store loaded yet. */
function arrancar() {
  jest.resetModules()
  mockDisco.clear()
  mockDisco.set('forward-app-storage', new Map([
    ['forward-auth-secure-v2', JSON.stringify({
      state: { accessToken: 'a1', refreshToken: 'r1', isAuthenticated: true, user: { id: 'u1', username: 'ana', roles: [], permissions: [] } }, version: 0,
    })],
    [TRIP, JSON.stringify({ state: { activeTripId: 'hoja-1' }, version: 1 })],
    [HOJA, JSON.stringify({ state: { hoja: { id: 'hoja-1', detalles: [] }, guardadaEl: null }, version: 1 })],
    [COLA, '[{"id":"entrega-1"}]'],
  ]))
  require('../index.js')
  return {
    ...(require('@/core/auth/lib/cerrarSesion') as typeof import('@/core/auth/lib/cerrarSesion')),
    ...(require('@/core/auth/store/auth.store') as typeof import('@/core/auth/store/auth.store')),
  }
}

describe('a logout after a cold start, without opening the console', () => {
  it.each([
    ['manual', (app: ReturnType<typeof arrancar>) => app.cerrarSesion()],
    ['forced', (app: ReturnType<typeof arrancar>) => app.cerrarSesion({ forzado: true })],
    ['refresh rejected', (app: ReturnType<typeof arrancar>) => app.alRechazarElRefresh({ invalidGrant: true })],
    ['only the tokens dropped', (app: ReturnType<typeof arrancar>) => app.useAuthStore.getState().logout()],
  ])('%s: the saved trip is gone and the offline queue stays', async (_caso, salir) => {
    const app = arrancar()
    expect(app.useAuthStore.getState().isAuthenticated).toBe(true)
    expect(disco().get(TRIP)).toContain('hoja-1')
    expect(disco().get(HOJA)).toContain('hoja-1')
    await salir(app)
    await new Promise((r) => setTimeout(r, 0))
    expect(app.useAuthStore.getState().isAuthenticated).toBe(false)
    expect(disco().get(TRIP)).toBeUndefined()
    expect(disco().get(HOJA)).toBeUndefined()
    expect(disco().get(COLA)).toBe('[{"id":"entrega-1"}]')
  })
})
