import { api } from '@/core/api/client'
import { ENCABEZADO_VERSION_DE_LA_APP, ponerEncabezadoDeVersion, versionDeLaApp } from '@/core/api/versionDeLaApp'

/** MF-07 (auditoría 10): cada pedido lleva `X-App-Version` con la versión instalada; solo informa. */
jest.mock('@/core/query/persistConfig', () => ({ mmkvPersister: { removeClient: jest.fn() } }))
jest.mock('@/src/core/utils/logger', () => ({ logger: { info: jest.fn(), warn: jest.fn(), error: jest.fn() } }))

const mockConstants: { expoConfig: { version?: unknown } | null } = { expoConfig: { version: '1.4.2' } }
jest.mock('expo-constants', () => ({ __esModule: true, default: { get expoConfig() { return mockConstants.expoConfig } } }))

const mockFetch = jest.fn()
const ok = () => mockFetch.mockResolvedValueOnce({ ok: true, status: 200, json: () => Promise.resolve({ success: true, data: [] }) })
const enviado = (nombre: string) => new Headers((mockFetch.mock.calls[0][1] as RequestInit).headers).get(nombre)

beforeEach(() => {
  mockFetch.mockReset()
  global.fetch = mockFetch as unknown as typeof fetch
  mockConstants.expoConfig = { version: '1.4.2' }
})

describe('X-App-Version', () => {
  it('cada pedido lleva la versión instalada', async () => {
    ok()
    await api.get('/api/v1/Ventas')
    expect(enviado(ENCABEZADO_VERSION_DE_LA_APP)).toBe('1.4.2')
  })

  it('sin versión legible (o con una rara) no viaja nada y el pedido sigue igual', async () => {
    for (const version of [undefined, '', 'con espacios', 'x'.repeat(40), 7]) {
      mockFetch.mockReset()
      mockConstants.expoConfig = { version }
      ok()
      await api.get('/api/v1/Ventas')
      expect(enviado(ENCABEZADO_VERSION_DE_LA_APP)).toBeNull()
      expect(enviado('Content-Type')).toBe('application/json')
    }
    mockConstants.expoConfig = null
    expect(versionDeLaApp()).toBeNull()
  })

  it('un encabezado puesto a mano en el pedido se respeta', () => {
    const headers = new Headers({ [ENCABEZADO_VERSION_DE_LA_APP]: '9.9.9' })
    ponerEncabezadoDeVersion(headers)
    expect(headers.get(ENCABEZADO_VERSION_DE_LA_APP)).toBe('9.9.9')
  })
})
