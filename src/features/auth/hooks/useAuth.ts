import { useState, useRef, useCallback, useEffect } from 'react';
import { useAuthStore, parsePermissionsFromArray } from '../store/auth.store';
import { configureApiClient, fetchWithTimeout, API_URL } from '@/core/api/client';
import { useQueryClient } from '@tanstack/react-query';
import { alRechazarElRefresh, cerrarSesion } from '../lib/cerrarSesion';
import { numeroDeSesion } from '../lib/numeroDeSesion';
import { anularPermisosPendientes } from '../lib/permisoDeHuella';
import { esSinRespuesta, esTiempoAgotado, mensajeDeError } from '@/core/api/errores';
import { logger } from '@/core/utils/logger';

// ─────────────────────────────────────────────────────────────────────────────
// Login Rate Limiting — Previene ataques de fuerza bruta desde el cliente
// Max 5 intentos, luego bloqueo de 30 segundos con backoff exponencial
// ─────────────────────────────────────────────────────────────────────────────
const MAX_ATTEMPTS = 5
const LOCKOUT_DURATION_MS = 30_000
const BASE_DELAY_MS = 1000

const SIN_PERMISOS = 'No pudimos cargar tus permisos. Intentá de nuevo.'

/** The one token request of the app's sign-ins: with the password, or with the fingerprint's permission. */
function pedirTokens(credenciales: { username: string; password: string; credencial?: 'dispositivo' }): Promise<Response> {
  return fetchWithTimeout(`${API_URL}/connect/token`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'password',
      ...credenciales,
      client_id: 'forward_mobile',
      scope: 'openid profile email roles offline_access',
    }).toString(),
  });
}

/** `permisoInvalido`: the server no longer accepts the permission. In any other failure it is still good. */
export type ResultadoDeHuella = { entro: true } | { entro: false; permisoInvalido: boolean; mensaje: string };

/** Only `error` decides (api-contract): never the status nor the text. Anything unknown keeps the permission. */
function rechazoDelPermiso(error: unknown, status: number): ResultadoDeHuella {
  if (error === 'invalid_grant') {
    return {
      entro: false,
      permisoInvalido: true,
      mensaje: 'Tu huella ya no sirve para entrar en este teléfono. Entrá con tu contraseña y activala de nuevo.',
    };
  }
  let mensaje = 'No pudimos entrar con tu huella. Probá de nuevo en un rato o entrá con tu contraseña.';
  if (error === 'temporarily_unavailable') mensaje = 'Tu cuenta está bloqueada por un rato. Tu huella sigue activa: probá de nuevo más tarde.';
  else if (status === 429) mensaje = 'Hubo demasiados intentos. Esperá un momento y probá de nuevo.';
  return { entro: false, permisoInvalido: false, mensaje };
}

export function useAuth() {
  const setTokens = useAuthStore((s) => s.setTokens);
  const setUser = useAuthStore((s) => s.setUser);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Rate limiting state
  const [failedAttempts, setFailedAttempts] = useState(0);
  const [lockedUntil, setLockedUntil] = useState<number | null>(null);
  const lastAttemptRef = useRef<number>(0);
  // The lockout timer is cleared on unmount and before a new one is set, so no callback runs after teardown.
  const lockoutTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => {
    if (lockoutTimerRef.current) clearTimeout(lockoutTimerRef.current);
    lockoutTimerRef.current = null;
  }, []);

  const queryClient = useQueryClient();

  const isLocked = lockedUntil !== null && Date.now() < lockedUntil;
  const lockRemainingMs = isLocked ? (lockedUntil! - Date.now()) : 0;

  /** 
   * Refresca el perfil y permisos del usuario actual.
   * Útil cuando se cambia de pantalla o se rehidrata la app.
   */
  const refreshPermissions = useCallback(async (token?: string): Promise<boolean> => {
    const accessToken = token ?? useAuthStore.getState().accessToken;
    if (!accessToken) return false;
    const sesion = numeroDeSesion();

    try {
      const [profileRes, permissionsRes] = await Promise.all([
        fetchWithTimeout(`${API_URL}/api/v1/users/me?t=${Date.now()}`, {
          headers: { 
            Authorization: `Bearer ${accessToken}`,
            'Cache-Control': 'no-cache',
            'Pragma': 'no-cache'
          },
        }),
        fetchWithTimeout(`${API_URL}/api/v1/users/me/permissions?t=${Date.now()}`, {
          headers: { 
            Authorization: `Bearer ${accessToken}`,
            'Cache-Control': 'no-cache',
            'Pragma': 'no-cache'
          },
        })
      ]);

      if (profileRes.ok && permissionsRes.ok) {
        const profile = await profileRes.json();
        const permissionsData = await permissionsRes.json();
        // That session was closed meanwhile: the store may already be someone else's.
        if (numeroDeSesion() !== sesion) return false;
        
        const rawPermissions = permissionsData.permissions ?? permissionsData.Permissions ?? [];
        const parsedPermissions = parsePermissionsFromArray(rawPermissions);

        setUser({
          ...profile,
          username: profile.username ?? profile.email ?? profile.userName ?? profile.UserName ?? '',
          nombre: profile.nombre ?? profile.Nombre,
          apellido: profile.apellido ?? profile.Apellido,
          roles: profile.roles ?? profile.Roles ?? [],
          permissions: parsedPermissions,
        });
        return true;
      }
      return false;
    } catch (err) {
      logger.error("[useAuth] Failed to refresh permissions:", err);
      return false;
    }
  }, [setUser]);

  /**
   * Opens the session with the tokens of either sign-in; `permisoDeOrigen` is the fingerprint permission's id, or null
   * for the password. False if the profile and permissions did not load: there is no usable session, so it is closed.
   */
  const abrirSesion = useCallback(async (tokens: { access_token: string; refresh_token?: string }, permisoDeOrigen: string | null): Promise<boolean> => {
    // Lo que quedó en la caché (y en el teléfono) es de la sesión anterior, quizá de otro usuario.
    queryClient.clear();
    setTokens({
      accessToken: tokens.access_token,
      refreshToken: tokens.refresh_token ?? '',
    });
    useAuthStore.getState().setPermisoDeOrigen(permisoDeOrigen);
    const sesion = numeroDeSesion();

    // Configurar el cliente HTTP
    configureApiClient({
      getToken: () => useAuthStore.getState().accessToken,
      getRefreshToken: () => useAuthStore.getState().refreshToken,
      onTokensRefreshed: (newTokens) => {
        useAuthStore.getState().setTokens(newTokens);
      },
      onUnauthorized: alRechazarElRefresh,
    });

    // Cargar perfil y permisos inmediatamente. Sin ellos no hay sesión usable: no se reporta éxito.
    const cargado = await refreshPermissions(tokens.access_token);
    if (cargado) void anularPermisosPendientes();
    // Not a forced logout: the fingerprint stays. If it was already closed, the open one belongs to a later sign-in.
    else if (numeroDeSesion() === sesion) await cerrarSesion();
    return cargado;
  }, [queryClient, setTokens, refreshPermissions]);

  const login = useCallback(async (username: string, password: string): Promise<boolean> => {
    // ── Rate limit check ──
    if (isLocked) {
      const secs = Math.ceil(lockRemainingMs / 1000);
      setError(`Demasiados intentos. Esperá ${secs} segundos.`);
      return false;
    }

    // Backoff entre intentos
    const now = Date.now();
    const delay = failedAttempts > 0 ? BASE_DELAY_MS * Math.pow(2, failedAttempts - 1) : 0;
    const timeSinceLastAttempt = now - lastAttemptRef.current;
    if (delay > 0 && timeSinceLastAttempt < delay) {
      const waitSecs = Math.ceil((delay - timeSinceLastAttempt) / 1000);
      setError(`Esperá ${waitSecs} segundo${waitSecs > 1 ? 's' : ''} antes de reintentar.`);
      return false;
    }

    setIsLoading(true);
    setError(null);
    lastAttemptRef.current = Date.now();

    try {
      const tokenRes = await pedirTokens({ username: username.trim(), password: password.trim() });

      if (!tokenRes.ok) {
        const err = await tokenRes.json().catch(() => ({}));
        const newAttempts = failedAttempts + 1;
        setFailedAttempts(newAttempts);

        if (newAttempts >= MAX_ATTEMPTS) {
          setLockedUntil(Date.now() + LOCKOUT_DURATION_MS);
          if (lockoutTimerRef.current) clearTimeout(lockoutTimerRef.current);
          lockoutTimerRef.current = setTimeout(() => {
            lockoutTimerRef.current = null;
            setLockedUntil(null);
            setFailedAttempts(0);
          }, LOCKOUT_DURATION_MS);
        }

        // Traducción de errores amigable
        let friendlyError = 'Credenciales inválidas.';
        const errDesc = (err?.error_description || err?.error || '').toLowerCase();
        
        if (errDesc.includes('invalid_grant')) {
          friendlyError = 'Usuario o contraseña incorrectos.';
        } else if (errDesc.includes('inactive') || errDesc.includes('not active') || errDesc.includes('desactivado') || errDesc.includes('inactive')) {
          friendlyError = 'El usuario se encuentra inactivo. Contactá al administrador.';
        } else if (errDesc.includes('locked')) {
          friendlyError = 'La cuenta se encuentra bloqueada.';
        } else if (errDesc) {
          friendlyError = err?.error_description || err?.error;
        }

        throw new Error(friendlyError);
      }

      const tokens = await tokenRes.json();
      setFailedAttempts(0);
      setLockedUntil(null);

      if (!(await abrirSesion(tokens, null))) {
        setIsLoading(false);
        setError(SIN_PERMISOS);
        return false;
      }

      setIsLoading(false);
      return true;
    } catch (err: unknown) {
      setIsLoading(false);
      setError(esTiempoAgotado(err)
        ? 'El servidor tardó demasiado en responder. Intentá de nuevo.'
        : (err as { message?: string } | null)?.message ?? 'No se pudo conectar al servidor.');
      return false;
    }
  }, [failedAttempts, isLocked, lockRemainingMs, abrirSesion]);

  /**
   * "Entrar con huella": exchanges the device permission for a normal session. Apart from `login` on purpose: a
   * rejected permission is not a wrong password, so it neither counts as an attempt nor marks the fields, and the
   * result says whether the permission is still good. It is sent as the server gave it.
   */
  const entrarConPermiso = useCallback(async (permiso: { id: string; usuario: string; permiso: string }): Promise<ResultadoDeHuella> => {
    setIsLoading(true);
    setError(null);
    try {
      const res = await pedirTokens({ username: permiso.usuario, password: permiso.permiso, credencial: 'dispositivo' });
      const cuerpo = await res.json().catch(() => null);
      if (!res.ok || !cuerpo?.access_token) return rechazoDelPermiso(res.ok ? null : cuerpo?.error, res.status);
      if (await abrirSesion(cuerpo, permiso.id)) return { entro: true };
      return { entro: false, permisoInvalido: false, mensaje: SIN_PERMISOS };
    } catch (err: unknown) {
      if (esSinRespuesta(err)) return { entro: false, permisoInvalido: false, mensaje: mensajeDeError(err) };
      return rechazoDelPermiso(null, 0);
    } finally {
      setIsLoading(false);
    }
  }, [abrirSesion]);

  const logout = useCallback(async () => {
    await cerrarSesion();
  }, []);

  return {
    login,
    entrarConPermiso,
    logout,
    refreshPermissions,
    isLoading,
    error,
    failedAttempts,
    isLocked,
    lockRemainingMs,
  };
}
