/**
 * Turning the fingerprint on and off against the server (api-contract, "Permiso de dispositivo para la huella").
 * The HTTP client is the real one: each case is decided by the status and the `codigo` it reads from the answer.
 */
const mockStore = new Map<string, string>()
const mockGuardar = jest.fn(async (k: string, v: string) => { mockStore.set(k, v) })
jest.mock('expo-secure-store', () => ({
  getItemAsync: async (k: string) => mockStore.get(k) ?? null,
  setItemAsync: (k: string, v: string) => mockGuardar(k, v),
  deleteItemAsync: async (k: string) => { mockStore.delete(k) },
}))
const mockConstants = { deviceName: 'Moto G54' as string | undefined }
jest.mock('expo-constants', () => ({ __esModule: true, default: { get deviceName() { return mockConstants.deviceName }, expoConfig: {} } }))

import { configureApiClient } from '@/core/api/client'
import { activarHuella, anularPermisosPendientes, apagarHuella, nombreDelTelefono, servidorSinHuella } from '../lib/permisoDeHuella'
import { storage } from '@/core/utils/storage'
import { useAuthStore } from '../store/auth.store'
import { isBiometricLoginEnabled, savePermission } from '../utils/biometrics'

const PERMISO = 'forward_biometric_permiso'
const EMITIDO = { id: 'p-1', permiso: 'permiso-secreto', venceEn: '2027-03-10T00:00:00Z' }
const CREDS = { usuario: ' emanuel.p ', password: ' secreta123 ' }

const mockFetch = jest.fn()
const responde = (status: number, cuerpo: unknown) =>
  new Response(cuerpo === undefined ? null : JSON.stringify(cuerpo), { status, headers: { 'Content-Type': 'application/json' } })
const pedidos = () => mockFetch.mock.calls.map(([url, init]) => `${init?.method ?? 'GET'} ${String(url).replace(/^https?:\/\/[^/]+/, '')}`)
const conSesionDe = (id: string) =>
  useAuthStore.setState({ isAuthenticated: true, accessToken: 't1', refreshToken: 'r1', user: { id, username: id } as never })

beforeEach(() => {
  jest.clearAllMocks()
  mockStore.clear()
  for (const k of storage.getAllKeys()) if (k.startsWith('huella')) storage.remove(k)
  mockConstants.deviceName = 'Moto G54'
  mockGuardar.mockImplementation(async (k, v) => { mockStore.set(k, v) })
  mockFetch.mockReset()
  global.fetch = mockFetch as never
  conSesionDe('u1')
  configureApiClient({
    getToken: () => useAuthStore.getState().accessToken,
    getRefreshToken: () => useAuthStore.getState().refreshToken,
    onTokensRefreshed: () => {},
    onUnauthorized: () => {},
  })
})

describe('turning the fingerprint on', () => {
  it('asks the server with the password and the phone name, and stores only the permission', async () => {
    mockFetch.mockResolvedValueOnce(responde(200, EMITIDO))
    expect(await activarHuella(CREDS)).toEqual({ activada: true })
    expect(pedidos()).toEqual(['POST /api/v1/Sessions/dispositivo'])
    expect(JSON.parse(mockFetch.mock.calls[0][1].body)).toEqual({ password: 'secreta123', dispositivo: 'Moto G54' })
    expect(JSON.parse(mockStore.get(PERMISO)!)).toEqual({ ...EMITIDO, usuario: 'emanuel.p' })
    expect([...mockStore.values()].join()).not.toContain('secreta123')
    expect(await isBiometricLoginEnabled()).toBe(true)
  })

  it.each([
    ['wrong password or locked account', 400, { codigo: 'SolicitudInvalida', detail: 'texto del servidor' }, 'La contraseña no es correcta o la cuenta está bloqueada.'],
    ['a server from before the permission', 404, undefined, 'Entrar con huella todavía no está disponible.'],
    ['too many requests', 429, { codigo: 'DemasiadosIntentos', detail: 'texto del servidor' }, 'Hubo demasiados intentos. Esperá un momento y probá de nuevo.'],
    ['a server failure', 500, { detail: 'texto del servidor' }, 'No pudimos activar la huella. Probá de nuevo en un rato.'],
    ['an answer without the permission', 200, {}, 'No pudimos activar la huella. Probá de nuevo en un rato.'],
  ])('%s: says why, saves nothing and the session stays open', async (_caso, status, cuerpo, motivo) => {
    mockFetch.mockResolvedValue(responde(status, cuerpo))
    expect(await activarHuella(CREDS)).toEqual({ activada: false, motivo })
    expect(mockStore.size).toBe(0)
    expect(useAuthStore.getState().isAuthenticated).toBe(true)
  })

  it('offline: says so and saves nothing', async () => {
    mockFetch.mockRejectedValue(new TypeError('Network request failed'))
    expect(await activarHuella(CREDS)).toEqual({ activada: false, motivo: 'Sin conexión. Revisá tu red e intentá de nuevo.' })
    expect(mockStore.size).toBe(0)
  })

  it('cancelling on the phone revokes the permission that was just issued', async () => {
    mockFetch.mockResolvedValueOnce(responde(200, EMITIDO)).mockResolvedValueOnce(responde(200, {}))
    mockGuardar.mockRejectedValueOnce(new Error('cancelled'))
    expect(await activarHuella(CREDS)).toEqual({ activada: false, motivo: 'No se confirmó la huella en el teléfono.' })
    expect(pedidos()).toEqual(['POST /api/v1/Sessions/dispositivo', 'DELETE /api/v1/Sessions/p-1'])
    expect(mockStore.size).toBe(0)
  })

  it.each([
    ['the session was closed', () => useAuthStore.setState({ isAuthenticated: false, accessToken: null, refreshToken: null, user: null })],
    ['someone else signed in', () => conSesionDe('u2')],
  ])('if %s while the server answered, nothing is saved', async (_caso, cambiar) => {
    mockFetch.mockImplementationOnce(async () => { cambiar(); return responde(200, EMITIDO) })
    expect(await activarHuella(CREDS)).toMatchObject({ activada: false })
    expect(mockStore.size).toBe(0)
    // Not even asked to confirm: the prompt would come up over someone else's session.
    expect(mockGuardar).not.toHaveBeenCalled()
    // Issued and unused: revoked when its owner signs in again, never under the other person's session.
    expect(pedidos()).toEqual(['POST /api/v1/Sessions/dispositivo'])
    mockFetch.mockResolvedValue(responde(200, {}))
    conSesionDe('u2')
    await anularPermisosPendientes()
    expect(pedidos()).toHaveLength(1)
    conSesionDe('u1')
    await anularPermisosPendientes()
    expect(pedidos().slice(1)).toEqual(['DELETE /api/v1/Sessions/p-1'])
  })

  it('if the session was closed during the system prompt, what was saved is deleted', async () => {
    mockFetch.mockResolvedValueOnce(responde(200, EMITIDO))
    mockGuardar.mockImplementationOnce(async (k, v) => {
      mockStore.set(k, v)
      useAuthStore.setState({ isAuthenticated: false, accessToken: null, refreshToken: null, user: null })
    })
    expect(await activarHuella(CREDS)).toMatchObject({ activada: false })
    expect(mockStore.has(PERMISO)).toBe(false)
    expect(await isBiometricLoginEnabled()).toBe(false)
    mockFetch.mockResolvedValueOnce(responde(200, {}))
    conSesionDe('u1')
    await anularPermisosPendientes()
    expect(pedidos().slice(1)).toEqual(['DELETE /api/v1/Sessions/p-1'])
  })

  it('only a 404 marks the server as not having it: for seven days, and activating clears it', async () => {
    mockFetch.mockResolvedValueOnce(responde(500, {}))
    await activarHuella(CREDS)
    expect(servidorSinHuella()).toBe(false)
    mockFetch.mockResolvedValueOnce(responde(404, undefined))
    await activarHuella(CREDS)
    expect(servidorSinHuella()).toBe(true)
    const ahora = jest.spyOn(Date, 'now').mockReturnValue(Date.now() + 8 * 24 * 60 * 60 * 1000)
    expect(servidorSinHuella()).toBe(false)
    ahora.mockRestore()
    expect(servidorSinHuella()).toBe(true)
    mockFetch.mockResolvedValueOnce(responde(200, EMITIDO))
    await activarHuella(CREDS)
    expect(servidorSinHuella()).toBe(false)
  })
})

describe('the phone name', () => {
  it('is cut to what the server accepts, and never empty', () => {
    mockConstants.deviceName = 'x'.repeat(140)
    expect(nombreDelTelefono()).toHaveLength(100)
    mockConstants.deviceName = undefined
    expect(nombreDelTelefono()).toMatch(/^(iPhone|Teléfono Android)$/)
  })
})

describe('turning the fingerprint off', () => {
  const encendida = () => savePermission({ ...EMITIDO, usuario: 'emanuel.p' })
  const anulaciones = () => pedidos().filter((p) => p.startsWith('DELETE'))

  it.each([
    ['200', () => mockFetch.mockResolvedValue(responde(200, {})), 'anulada', 0],
    ['404, already revoked', () => mockFetch.mockResolvedValue(responde(404, { codigo: 'NoEncontrado' })), 'anulada', 0],
    ['403, not this person\'s', () => mockFetch.mockResolvedValue(responde(403, { codigo: 'SinPermiso' })), 'solo-telefono', 0],
    // Without the API's own code it was a proxy or a firewall: the server never said anything about the permission.
    ['404 html', () => mockFetch.mockImplementation(async () => new Response('<html>nginx</html>', { status: 404 })), 'pendiente', 1],
    ['404 without codigo', () => mockFetch.mockImplementation(async () => responde(404, {})), 'pendiente', 1],
    ['403 html', () => mockFetch.mockImplementation(async () => new Response('<html>blocked</html>', { status: 403 })), 'pendiente', 1],
    ['403 without codigo', () => mockFetch.mockImplementation(async () => responde(403, {})), 'pendiente', 1],
    ['500', () => mockFetch.mockImplementation(async () => responde(500, {})), 'pendiente', 1],
    ['429', () => mockFetch.mockImplementation(async () => responde(429, { codigo: 'DemasiadosIntentos' })), 'pendiente', 1],
    ['no network', () => mockFetch.mockRejectedValue(new TypeError('Network request failed')), 'pendiente', 1],
  ])('%s: off on the phone, says what the server did, and only retries what was not settled', async (_caso, preparar, resultado, reintentos) => {
    await encendida()
    preparar()
    expect(await apagarHuella('emanuel.p')).toBe(resultado)
    expect(mockStore.has(PERMISO)).toBe(false)
    expect(await isBiometricLoginEnabled()).toBe(false)
    expect(anulaciones()).toEqual(['DELETE /api/v1/Sessions/p-1'])

    mockFetch.mockReset().mockImplementation(async () => responde(200, {}))
    await anularPermisosPendientes()
    await anularPermisosPendientes()
    expect(anulaciones()).toHaveLength(reintentos)
  })

  it('it is off on the phone, and remembered to revoke, before the server answers', async () => {
    await encendida()
    let soltar: (r: Response) => void = () => {}
    mockFetch.mockReturnValue(new Promise((r) => { soltar = r }))
    const apagando = apagarHuella('emanuel.p')
    for (let i = 0; i < 20; i++) await Promise.resolve()
    expect(await isBiometricLoginEnabled()).toBe(false)
    expect(storage.getString('huella-por-anular:u1')).toBe('["p-1"]')
    soltar(responde(200, {}))
    expect(await apagando).toBe('anulada')
    expect(storage.getString('huella-por-anular:u1')).toBeUndefined()
  })

  it('a damaged list of pending ones does not stop anything', async () => {
    storage.set('huella-por-anular:u1', '{no es json')
    await encendida()
    mockFetch.mockResolvedValue(responde(200, {}))
    await expect(anularPermisosPendientes()).resolves.toBeUndefined()
    expect(await apagarHuella('emanuel.p')).toBe('anulada')
  })

  it('with nothing to revoke it does not call the server', async () => {
    expect(await apagarHuella('emanuel.p')).toBe('solo-telefono')
    expect(mockFetch).not.toHaveBeenCalled()
  })
})
