import { useEffect } from 'react'
import { useRouter, useSegments, useRootNavigationState, usePathname, useGlobalSearchParams } from 'expo-router'
import { guardarDestino, rutaConParametros } from '@/core/navigation/destinoPostLogin'
import { useAuthStore } from '@/features/auth/store/auth.store'
import { configureApiClient } from '@/core/api/client'
import { useAuth } from '@/features/auth/hooks/useAuth'
import { cerrarSesion } from '@/features/auth/lib/cerrarSesion'
import { logger } from '@/core/utils/logger'

/**
 * Auth Guard Hook
 * - Configures the API client with full refresh token support
 * - Redirects to /login when not authenticated
 * - Redirects to /(tabs) if authenticated user lands on login
 *
 * Note: Now relies on RootLayout waiting for isHydrated, so no setTimeout needed.
 */
export function useAuthGuard() {
  const router = useRouter()
  const segments = useSegments()
  const pathname = usePathname()
  const parametros = useGlobalSearchParams()
  const rootNavigationState = useRootNavigationState()
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated)
  const isHydrated = useAuthStore((s) => s.isHydrated)
  const accessToken = useAuthStore((s) => s.accessToken)
  const { refreshPermissions } = useAuth()

  // 1. API Client Configuration
  useEffect(() => {
    if (isAuthenticated && accessToken) {
      configureApiClient({
        getToken: () => useAuthStore.getState().accessToken,
        getRefreshToken: () => useAuthStore.getState().refreshToken,
        onTokensRefreshed: (tokens) => {
          useAuthStore.getState().setTokens(tokens)
        },
        onUnauthorized: () => {
          // Forced logout: clears the same as a manual one, the fingerprint login included (M9, SEG-04); only the
          // per-user offline queues stay.
          void cerrarSesion({ forzado: true })
        },
      })

      // Background refresh of permissions
      refreshPermissions().catch(err =>
        logger.error('[useAuthGuard] Error refreshing permissions on boot:', err)
      )
    }
  }, [isAuthenticated, accessToken, refreshPermissions])

  // 2. Navigation Logic
  useEffect(() => {
    // Only run if store is ready and navigation is mounted
    if (!isHydrated || !rootNavigationState?.key) return

    const inLoginScreen = segments[0] === 'login'
    const hasValidSession = isAuthenticated && !!accessToken

    if (!hasValidSession && !inLoginScreen) {
      // Force cleanup if state is inconsistent
      if (isAuthenticated) void cerrarSesion({ forzado: true })

      // Remember where it was going (deep link or expired session): the login returns there (MA-07).
      guardarDestino(rutaConParametros(pathname, parametros))

      // Navigate to login
      router.replace('/login')
    } else if (hasValidSession && inLoginScreen) {
      // Already logged in, go to dashboard
      router.replace('/(tabs)')
    }
  }, [isAuthenticated, accessToken, isHydrated, segments, rootNavigationState?.key, router])
}
