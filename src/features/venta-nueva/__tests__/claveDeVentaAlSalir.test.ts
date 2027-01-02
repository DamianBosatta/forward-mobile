/**
 * S8 (auditoría 12): cerrar sesión no borra la clave de una venta sin respuesta. Si se fuera, quien vuelve a entrar y
 * confirma el mismo borrador grabaría la venta dos veces. Pasa por la entrada real (`index.js` y después `app/_layout`),
 * igual que `__tests__/cierreDeSesionDesdeLaEntrada.test.ts`: así corren todas las limpiezas que la app registra.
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
// El router necesita Metro (`require.context`): lo primero que hace es cargar el layout raíz.
jest.mock('expo-router/entry', () => { require('../../../../app/_layout') })
jest.setTimeout(60_000)

const DE_VENTA = 'idempotencia:u1:venta-nueva'
const DE_VENTA_DE_OTRO = 'idempotencia:u2:venta-nueva'
const DE_GASTO = 'idempotencia:u1:gasto'
const disco = () => mockDisco.get('forward-app-storage')!
const guardada = (clave: string) => JSON.stringify({ '["","borrador:b1"]': { clave, en: Date.now() } })

/** Arranque en frío con una venta sin respuesta: solo lo que hay en disco. */
function arrancar() {
  jest.resetModules()
  mockDisco.clear()
  mockDisco.set('forward-app-storage', new Map([
    ['forward-auth-secure-v2', JSON.stringify({
      state: { accessToken: 'a1', refreshToken: 'r1', isAuthenticated: true, user: { id: 'u1', username: 'ana', roles: [], permissions: [] } }, version: 0,
    })],
    [DE_VENTA, guardada('mobile-1')],
    [DE_VENTA_DE_OTRO, guardada('mobile-2')],
    [DE_GASTO, guardada('mobile-3')],
  ]))
  require('../../../../index.js')
  return require('@/core/auth/lib/cerrarSesion') as typeof import('@/core/auth/lib/cerrarSesion')
}

describe('S8: cerrar sesión conserva la clave de la venta', () => {
  it('al cerrar sesión a mano', async () => {
    const app = arrancar()
    expect(disco().get(DE_VENTA)).toContain('mobile-1')
    await app.cerrarSesion()
    await new Promise((r) => setTimeout(r, 0))
    expect(disco().get('forward-auth-secure-v2') ?? '').not.toContain('a1')
    expect(disco().get(DE_VENTA)).toContain('mobile-1')
    expect(disco().get(DE_VENTA_DE_OTRO)).toContain('mobile-2')
    expect(disco().get(DE_GASTO)).toContain('mobile-3')
  })
})
