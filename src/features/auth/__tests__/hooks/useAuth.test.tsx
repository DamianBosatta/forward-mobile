import { renderHook, act } from '@testing-library/react-native';
import { useAuth } from '../../hooks/useAuth';
import { useAuthStore } from '../../store/auth.store';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import React from 'react';
import { cerrarSesion } from '../../lib/cerrarSesion';

// Mocks
jest.mock('../../store/auth.store', () => {
  const mockStore = {
    setTokens: jest.fn(),
    setUser: jest.fn(),
    setPermisoDeOrigen: jest.fn(),
    logout: jest.fn(),
  };

  const useAuthStoreMock = jest.fn((selector?: (s: typeof mockStore) => unknown) => (selector ? selector(mockStore) : mockStore)) as any;
  useAuthStoreMock.getState = jest.fn(() => ({
    ...mockStore,
    accessToken: 'fake-token'
  }));

  return {
    useAuthStore: useAuthStoreMock,
    parsePermissionsFromArray: jest.fn((arr) => arr)
  };
});

jest.mock('@/core/api/client', () => ({
  configureApiClient: jest.fn(),
  fetchWithTimeout: (url: string, init?: RequestInit) => fetch(url, init),
  API_URL: 'http://test-api.com'
}));

jest.mock('../../lib/cerrarSesion', () => ({ cerrarSesion: jest.fn(async () => {}) }));

const queryClient = new QueryClient();
const wrapper = ({ children }: { children: React.ReactNode }) => (
  <QueryClientProvider client={queryClient}>
    {children}
  </QueryClientProvider>
);

describe('useAuth Hook', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    global.fetch = jest.fn();
  });

  it('deberia traducir invalid_grant a un mensaje amigable', async () => {
    (global.fetch as jest.Mock).mockResolvedValueOnce({
      ok: false,
      json: async () => ({ error_description: 'invalid_grant' })
    });

    const { result } = renderHook(() => useAuth(), { wrapper });

    await act(async () => {
      const success = await result.current.login('admin', '123');
      expect(success).toBe(false);
    });

    expect(result.current.error).toBe('Usuario o contraseña incorrectos.');
  });

  it('deberia traducir inactive a cuenta inactiva', async () => {
    (global.fetch as jest.Mock).mockResolvedValueOnce({
      ok: false,
      json: async () => ({ error_description: 'The user is inactive' })
    });

    const { result } = renderHook(() => useAuth(), { wrapper });

    await act(async () => {
      const success = await result.current.login('admin', '123');
      expect(success).toBe(false);
    });

    expect(result.current.error).toBe('El usuario se encuentra inactivo. Contactá al administrador.');
  });

  it('al entrar borra la caché que haya quedado en el teléfono de otro usuario', async () => {
    queryClient.setQueryData(['inicio', 'resumen'], { ventas: null, compras: null, autorizacionesPendientes: null });
    (global.fetch as jest.Mock)
      .mockResolvedValueOnce({ ok: true, json: async () => ({ access_token: 'a', refresh_token: 'r' }) })
      .mockResolvedValue({ ok: true, json: async () => ({}) });

    const { result } = renderHook(() => useAuth(), { wrapper });

    await act(async () => {
      expect(await result.current.login('vendedor', '123')).toBe(true);
    });

    expect(queryClient.getQueryCache().getAll()).toHaveLength(0);
  });

  it('guarda el depósito del usuario que manda GET /users/me (9C): la disponibilidad se consulta ahí', async () => {
    (global.fetch as jest.Mock)
      .mockResolvedValueOnce({ ok: true, json: async () => ({ id: 'u1', email: 'v@x.com', roles: ['Empleado'], depositoId: 'dep-haedo' }) })
      .mockResolvedValueOnce({ ok: true, json: async () => ({ permissions: [] }) });
    const { result } = renderHook(() => useAuth(), { wrapper });

    await act(async () => {
      expect(await result.current.refreshPermissions('tok')).toBe(true);
    });

    const setUser = (useAuthStore as unknown as jest.Mock)().setUser as jest.Mock;
    expect(setUser).toHaveBeenCalledWith(expect.objectContaining({ id: 'u1', depositoId: 'dep-haedo' }));
  });
});

/** "Entrar con huella": the exchange of the device permission (api-contract, "Permiso de dispositivo para la huella"). */
describe('entrarConPermiso', () => {
  const PERMISO = { id: 'p-1', usuario: 'emanuel.p', permiso: ' permiso-tal-cual ' };
  const canjear = async () => {
    const { result } = renderHook(() => useAuth(), { wrapper });
    let r: unknown;
    await act(async () => { r = await result.current.entrarConPermiso(PERMISO); });
    return { r, hook: result.current };
  };
  const storeFalso = () => (useAuthStore as unknown as jest.Mock)() as { setTokens: jest.Mock; setPermisoDeOrigen: jest.Mock; logout: jest.Mock };

  beforeEach(() => {
    jest.clearAllMocks();
    global.fetch = jest.fn();
  });

  it('sends the permission as the server gave it and opens a normal session', async () => {
    (global.fetch as jest.Mock)
      .mockResolvedValueOnce({ ok: true, status: 200, json: async () => ({ access_token: 'a', refresh_token: 'r' }) })
      .mockResolvedValue({ ok: true, status: 200, json: async () => ({}) });
    const { r } = await canjear();
    expect(r).toEqual({ entro: true });
    const [url, init] = (global.fetch as jest.Mock).mock.calls[0];
    expect(url).toBe('http://test-api.com/connect/token');
    expect(Object.fromEntries(new URLSearchParams(init.body))).toEqual({
      grant_type: 'password', username: 'emanuel.p', password: ' permiso-tal-cual ', credencial: 'dispositivo',
      client_id: 'forward_mobile', scope: 'openid profile email roles offline_access',
    });
    // The refresh token is stored like in any login: renewing the session does not change.
    expect(storeFalso().setTokens).toHaveBeenCalledWith({ accessToken: 'a', refreshToken: 'r' });
    expect(storeFalso().setPermisoDeOrigen).toHaveBeenCalledWith('p-1');
  });

  it('the password login does not send `credencial`', async () => {
    (global.fetch as jest.Mock).mockResolvedValue({ ok: true, status: 200, json: async () => ({ access_token: 'a' }) });
    const { result } = renderHook(() => useAuth(), { wrapper });
    await act(async () => { await result.current.login(' admin ', ' 123 '); });
    expect(Object.fromEntries(new URLSearchParams((global.fetch as jest.Mock).mock.calls[0][1].body))).toEqual({
      grant_type: 'password', username: 'admin', password: '123',
      client_id: 'forward_mobile', scope: 'openid profile email roles offline_access',
    });
    expect(storeFalso().setPermisoDeOrigen).toHaveBeenCalledWith(null);
  });

  it.each([
    ['invalid_grant', 400, { error: 'invalid_grant' }, true, /activala de nuevo/],
    ['invalid_grant whatever the status', 403, { error: 'invalid_grant' }, true, /activala de nuevo/],
    ['locked account', 400, { error: 'temporarily_unavailable' }, false, /bloqueada.*sigue activa/],
    ['invalid_grant only in the text', 400, { error: 'invalid_request', error_description: 'invalid_grant' }, false, /Probá de nuevo/],
    ['too many requests', 429, { title: 'Demasiados' }, false, /demasiados intentos/],
    ['server failure', 503, { detail: 'x' }, false, /Probá de nuevo/],
    ['an answer that is not JSON', 502, undefined, false, /Probá de nuevo/],
  ])('%s: permission deleted = %4$s', async (_caso, status, cuerpo, permisoInvalido, mensaje) => {
    (global.fetch as jest.Mock).mockResolvedValueOnce({
      ok: false, status, json: async () => { if (!cuerpo) throw new SyntaxError('html'); return cuerpo; },
    });
    const { r, hook } = await canjear();
    expect(r).toEqual({ entro: false, permisoInvalido, mensaje: expect.stringMatching(mensaje) });
    // It is not a wrong password: no attempt is counted, no field is marked, no session is opened.
    expect(hook).toMatchObject({ error: null, failedAttempts: 0, isLocked: false, isLoading: false });
    expect(storeFalso().setTokens).not.toHaveBeenCalled();
  });

  it('a 200 that is not the API (a captive portal) keeps the permission and opens nothing', async () => {
    (global.fetch as jest.Mock).mockResolvedValueOnce({ ok: true, status: 200, json: async () => { throw new SyntaxError('html'); } });
    expect((await canjear()).r).toMatchObject({ entro: false, permisoInvalido: false });
    expect(storeFalso().setTokens).not.toHaveBeenCalled();
  });

  it.each([
    ['offline', new TypeError('Network request failed'), 'Sin conexión. Revisá tu red e intentá de nuevo.'],
    ['timeout', Object.assign(new Error('Aborted'), { name: 'AbortError' }), 'La conexión tardó demasiado. Intentá de nuevo.'],
  ])('%s: keeps the permission and says so', async (_caso, falla, mensaje) => {
    (global.fetch as jest.Mock).mockRejectedValueOnce(falla);
    expect((await canjear()).r).toEqual({ entro: false, permisoInvalido: false, mensaje });
  });

  it('if the permissions do not load after a good exchange, it closes without forgetting the fingerprint', async () => {
    (global.fetch as jest.Mock)
      .mockResolvedValueOnce({ ok: true, status: 200, json: async () => ({ access_token: 'a', refresh_token: 'r' }) })
      .mockResolvedValue({ ok: false, status: 500, json: async () => ({}) });
    const { r } = await canjear();
    expect(r).toEqual({ entro: false, permisoInvalido: false, mensaje: 'No pudimos cargar tus permisos. Intentá de nuevo.' });
    expect(cerrarSesion).toHaveBeenCalledWith();
    // Dropping only the tokens counts as a forced logout, which deletes the fingerprint.
    expect(storeFalso().logout).not.toHaveBeenCalled();
  });
});
