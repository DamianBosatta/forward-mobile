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
import { activarHuella, apagarHuella, nombreDelTelefono } from '../lib/permisoDeHuella'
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
  })

  it('if the session was closed during the system prompt, what was saved is deleted', async () => {
    mockFetch.mockResolvedValueOnce(responde(200, EMITIDO))
    mockGuardar.mockImplementationOnce(async (k, v) => {
      mockStore.set(k, v)
      useAuthStore.setState({ isAuthenticated: false, accessToken: null, refreshToken: null, user: null })
    })
    expect(await activarHuella(CREDS)).toMatchObject({ activada: false })
    expect(mockStore.size).toBe(0)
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
  // Ends the request left hanging, so its timeout does not outlive the test.
  let soltar: (r: Response) => void = () => {}
  afterEach(() => soltar(responde(200, {})))

  it('deletes the permission from the phone and revokes it on the server', async () => {
    await encendida()
    mockFetch.mockResolvedValueOnce(responde(200, {}))
    await apagarHuella('emanuel.p')
    expect(mockStore.has(PERMISO)).toBe(false)
    expect(await isBiometricLoginEnabled()).toBe(false)
    expect(pedidos()).toEqual(['DELETE /api/v1/Sessions/p-1'])
  })

  it.each([
    ['offline', () => mockFetch.mockRejectedValue(new TypeError('Network request failed'))],
    ['already revoked (404)', () => mockFetch.mockResolvedValue(responde(404, { codigo: 'NoEncontrado' }))],
    ['a server that never answers', () => mockFetch.mockReturnValue(new Promise((r) => { soltar = r }))],
  ])('%s: it is off on the phone all the same, without waiting', async (_caso, preparar) => {
    await encendida()
    preparar()
    await expect(apagarHuella('emanuel.p')).resolves.toBeUndefined()
    expect(mockStore.has(PERMISO)).toBe(false)
    expect(await isBiometricLoginEnabled()).toBe(false)
  })

  it('with nothing to revoke it does not call the server', async () => {
    await apagarHuella('emanuel.p')
    expect(mockFetch).not.toHaveBeenCalled()
  })
})
