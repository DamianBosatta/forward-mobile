import { renderHook, act } from '@testing-library/react-native';
import { useAuth } from '../../hooks/useAuth';
import { useAuthStore } from '../../store/auth.store';
import { api } from '@/core/api/client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import React from 'react';

// Mocks
jest.mock('../../store/auth.store', () => {
  const mockStore = {
    setTokens: jest.fn(),
    setUser: jest.fn(),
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
  api: { get: jest.fn() },
  fetchWithTimeout: (url: string, init?: RequestInit) => fetch(url, init),
  API_URL: 'http://test-api.com'
}));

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
    (api.get as jest.Mock).mockReset().mockResolvedValue({});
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
    (api.get as jest.Mock).mockImplementation(async (url: string) =>
      url.includes('/users/me/permissions')
        ? { permissions: [] }
        : { id: 'u1', email: 'v@x.com', roles: ['Empleado'], depositoId: 'dep-haedo' });
    const { result } = renderHook(() => useAuth(), { wrapper });

    await act(async () => {
      expect(await result.current.refreshPermissions('tok')).toBe(true);
    });

    const setUser = (useAuthStore as unknown as jest.Mock)().setUser as jest.Mock;
    expect(setUser).toHaveBeenCalledWith(expect.objectContaining({ id: 'u1', depositoId: 'dep-haedo' }));
  });

  // MA-06 (auditoría 10): perfil y permisos van por el cliente de la app (api.get), no por fetch a mano: misma
  // renovación del token ante un 401, mismo registro de errores y el mismo traceId.
  it('refreshPermissions pide el perfil y los permisos con api.get, con el token que recibe', async () => {
    const { result } = renderHook(() => useAuth(), { wrapper });

    await act(async () => {
      await result.current.refreshPermissions('tok');
    });

    const llamadas = (api.get as jest.Mock).mock.calls as [string, { headers: Record<string, string> }][];
    expect(llamadas.map(([url]) => url.replace(/\?t=\d+$/, '')).sort()).toEqual(['/api/v1/users/me', '/api/v1/users/me/permissions'])
    for (const [, opciones] of llamadas) expect(opciones.headers.Authorization).toBe('Bearer tok')
    expect(global.fetch).not.toHaveBeenCalled();
  });

  it('sin token explícito usa el de la sesión: no manda Authorization a mano', async () => {
    const { result } = renderHook(() => useAuth(), { wrapper });

    await act(async () => {
      await result.current.refreshPermissions();
    });

    const llamadas = (api.get as jest.Mock).mock.calls as [string, { headers: Record<string, string> }][];
    expect(llamadas).toHaveLength(2);
    for (const [, opciones] of llamadas) expect(opciones.headers.Authorization).toBeUndefined();
  });

  it('si el servidor rechaza el pedido (api.get lanza), da false y no toca el usuario', async () => {
    (api.get as jest.Mock).mockRejectedValue(new Error('500'));
    const { result } = renderHook(() => useAuth(), { wrapper });

    await act(async () => {
      expect(await result.current.refreshPermissions('tok')).toBe(false);
    });

    expect(((useAuthStore as unknown as jest.Mock)().setUser as jest.Mock)).not.toHaveBeenCalled();
  });
});
